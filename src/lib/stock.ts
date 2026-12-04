import { randomUUID } from "node:crypto";
import type { MovementType, Prisma, RoleCode } from "@prisma/client";
import { db } from "./db";
import { can } from "./roles";
import { StockError, type StockInput } from "./stock-input";
export { movementLabels, stockErrorMessage } from "./stock-input";

type Actor = { id: string; roles: readonly RoleCode[] };
type Tx = Prisma.TransactionClient;

const reversalRef = (key: string) => `STORNO:${key}`;
/** Eine Umbuchung besteht aus zwei Zeilen mit gemeinsamer Referenz. */
const movementKey = (m: {
  id: string;
  type: MovementType;
  reference: string | null;
}) => (m.type === "TRANSFER" && m.reference ? m.reference : m.id);

async function activeProduct(tx: Tx, productId: string) {
  const product = await tx.product.findUnique({ where: { id: productId } });
  if (!product || product.archived)
    throw new StockError(
      "Der Artikel wurde nicht gefunden oder ist archiviert.",
    );
  return product;
}
async function warehouse(tx: Tx, warehouseId: string) {
  const found = await tx.warehouse.findUnique({ where: { id: warehouseId } });
  if (!found) throw new StockError("Der Lagerort wurde nicht gefunden.");
  return found;
}
async function uniqueSku(tx: Tx) {
  for (;;) {
    const sku = "A-" + randomUUID().slice(0, 6).toUpperCase();
    if (!(await tx.product.findUnique({ where: { sku } }))) return sku;
  }
}

/** Buchungen aus Wareneingang („WE-…“), Inventur („INV-…“), Veranstaltung („VA-…“) oder Theke („VK-…“). */
const isLinked = (reference: string | null) =>
  !!reference && /^(WE|INV|VA|VK)-/.test(reference);

type Entry = { entity: string; id: string };
const tagged = (entity: string, ids: string[]): Entry[] =>
  ids.map((id) => ({ entity, id }));
type Op<K extends StockInput["operation"]> = Extract<
  StockInput,
  { operation: K }
>;

const unique = (lines: { id: string }[]) => {
  if (new Set(lines.map((l) => l.id)).size !== lines.length)
    throw new StockError("Ein Artikel steht doppelt in der Liste.");
};

async function createOrder(tx: Tx, input: Op<"order">): Promise<Entry[]> {
  unique(input.lines);
  if (!(await tx.supplier.findUnique({ where: { id: input.supplierId } })))
    throw new StockError("Der Lieferant wurde nicht gefunden.");
  const products = await tx.product.findMany({
    where: { id: { in: input.lines.map((l) => l.id) }, archived: false },
  });
  const price = new Map(products.map((p) => [p.id, p.purchasePriceCents]));
  if (price.size !== input.lines.length)
    throw new StockError(
      "Ein Artikel wurde nicht gefunden oder ist archiviert.",
    );
  const order = await tx.purchaseOrder.create({
    data: {
      supplierId: input.supplierId,
      status: "ORDERED",
      items: {
        create: input.lines.map((l) => ({
          productId: l.id,
          quantity: l.quantity,
          priceCents: price.get(l.id)!,
        })),
      },
    },
  });
  return tagged("PurchaseOrder", [order.id]);
}

async function openOrder(tx: Tx, orderId: string) {
  const order = await tx.purchaseOrder.findUnique({
    where: { id: orderId },
    include: {
      supplier: { select: { name: true } },
      items: { include: { receipts: { select: { quantity: true } } } },
    },
  });
  if (!order) throw new StockError("Die Bestellung wurde nicht gefunden.");
  if (order.status !== "ORDERED" && order.status !== "PARTIAL")
    throw new StockError("Diese Bestellung ist bereits abgeschlossen.");
  return order;
}
const received = (item: { receipts: { quantity: number }[] }) =>
  item.receipts.reduce((sum, r) => sum + r.quantity, 0);

async function receiveGoods(tx: Tx, input: Op<"receive">): Promise<Entry[]> {
  unique(input.lines);
  const order = await openOrder(tx, input.orderId);
  await warehouse(tx, input.warehouseId);
  const items = new Map(order.items.map((i) => [i.id, i]));
  const ids: string[] = [];
  for (const line of input.lines) {
    const item = items.get(line.id);
    if (!item)
      throw new StockError("Eine Position gehört nicht zu dieser Bestellung.");
    const open = item.quantity - received(item);
    if (line.quantity > open)
      throw new StockError(
        `Es wurde mehr eingetragen als noch offen ist (offen: ${open}).`,
      );
    const reference = `WE-${randomUUID()}`;
    await tx.goodsReceipt.create({
      data: {
        orderId: order.id,
        orderItemId: item.id,
        quantity: line.quantity,
        reference,
      },
    });
    item.receipts.push({ quantity: line.quantity });
    const movement = await tx.stockMovement.create({
      data: {
        productId: item.productId,
        warehouseId: input.warehouseId,
        quantity: line.quantity,
        type: "RECEIPT",
        reason: `Wareneingang: ${order.supplier.name}`.slice(0, 200),
        reference,
      },
    });
    ids.push(movement.id);
  }
  const complete = order.items.every((i) => received(i) >= i.quantity);
  await tx.purchaseOrder.update({
    where: { id: order.id },
    data: { status: complete ? "RECEIVED" : "PARTIAL" },
  });
  return tagged("StockMovement", ids);
}

/** Ohne Lieferung wird storniert, sonst wird der Rest nicht mehr erwartet. */
async function closeOrder(tx: Tx, orderId: string): Promise<Entry[]> {
  const order = await openOrder(tx, orderId);
  const any = order.items.some((i) => received(i) > 0);
  await tx.purchaseOrder.update({
    where: { id: order.id },
    data: { status: any ? "RECEIVED" : "CANCELLED" },
  });
  return tagged("PurchaseOrder", [order.id]);
}

async function countInventory(
  tx: Tx,
  input: Op<"inventory">,
): Promise<Entry[]> {
  unique(input.lines);
  await warehouse(tx, input.warehouseId);
  const productIds = input.lines.map((l) => l.id);
  const found = await tx.product.count({
    where: { id: { in: productIds }, archived: false },
  });
  if (found !== productIds.length)
    throw new StockError(
      "Ein Artikel wurde nicht gefunden oder ist archiviert.",
    );
  const sums = await tx.stockMovement.groupBy({
    by: ["productId"],
    where: { warehouseId: input.warehouseId, productId: { in: productIds } },
    _sum: { quantity: true },
  });
  const expected = new Map(
    sums.map((s) => [s.productId, s._sum.quantity ?? 0]),
  );
  const inventory = await tx.inventory.create({
    data: {
      warehouseId: input.warehouseId,
      completedAt: new Date(),
      items: {
        create: input.lines.map((l) => ({
          productId: l.id,
          expectedQuantity: expected.get(l.id) ?? 0,
          countedQuantity: l.quantity,
        })),
      },
    },
  });
  const ids: string[] = [];
  for (const line of input.lines) {
    const difference = line.quantity - (expected.get(line.id) ?? 0);
    if (!difference) continue;
    const movement = await tx.stockMovement.create({
      data: {
        productId: line.id,
        warehouseId: input.warehouseId,
        quantity: difference,
        type: "INVENTORY",
        reason: "Inventur",
        reference: `INV-${inventory.id}`,
      },
    });
    ids.push(movement.id);
  }
  return [
    ...tagged("Inventory", [inventory.id]),
    ...tagged("StockMovement", ids),
  ];
}

/** Noch nicht gelieferte Mengen aus offenen Bestellungen je Artikel. */
async function openOrdered() {
  const items = await db.purchaseOrderItem.findMany({
    where: { order: { status: { in: ["ORDERED", "PARTIAL"] } } },
    select: {
      productId: true,
      quantity: true,
      receipts: { select: { quantity: true } },
    },
  });
  const open = new Map<string, number>();
  for (const item of items)
    open.set(
      item.productId,
      (open.get(item.productId) ?? 0) +
        Math.max(0, item.quantity - received(item)),
    );
  return open;
}

async function record(tx: Tx, input: StockInput): Promise<Entry[]> {
  switch (input.operation) {
    case "product": {
      const category = await tx.productCategory.upsert({
        where: { name: input.category },
        create: { name: input.category },
        update: {},
      });
      if (
        input.supplierId &&
        !(await tx.supplier.findUnique({ where: { id: input.supplierId } }))
      )
        throw new StockError("Der Lieferant wurde nicht gefunden.");
      const data = {
        name: input.name,
        categoryId: category.id,
        unit: input.unit,
        purchasePriceCents: input.purchasePrice,
        salePriceCents: input.salePrice,
        minimumStock: input.minimumStock,
        supplierId: input.supplierId,
        archived: input.archived,
      };
      if (input.id) {
        const product = await tx.product.update({
          where: { id: input.id },
          data: { ...data, ...(input.sku ? { sku: input.sku } : {}) },
        });
        return tagged("StockMasterData", [product.id]);
      }
      const product = await tx.product.create({
        data: { ...data, sku: input.sku ?? (await uniqueSku(tx)) },
      });
      return tagged("StockMasterData", [product.id]);
    }
    case "warehouse": {
      const found = input.id
        ? await tx.warehouse.update({
            where: { id: input.id },
            data: { name: input.name },
          })
        : await tx.warehouse.create({ data: { name: input.name } });
      return tagged("StockMasterData", [found.id]);
    }
    case "supplier": {
      const data = {
        name: input.name,
        email: input.email,
        phone: input.phone,
        address: input.address,
      };
      const found = input.id
        ? await tx.supplier.update({ where: { id: input.id }, data })
        : await tx.supplier.create({ data });
      return tagged("StockMasterData", [found.id]);
    }
    case "movement": {
      await activeProduct(tx, input.productId);
      await warehouse(tx, input.warehouseId);
      const sign = input.kind === "receipt" || input.kind === "plus" ? 1 : -1;
      const type: MovementType =
        input.kind === "receipt"
          ? "RECEIPT"
          : input.kind === "issue"
            ? "ISSUE"
            : "INVENTORY";
      if (type === "INVENTORY" && !input.reason)
        throw new StockError("Bitte kurz den Grund der Korrektur angeben.");
      const movement = await tx.stockMovement.create({
        data: {
          productId: input.productId,
          warehouseId: input.warehouseId,
          quantity: sign * input.quantity,
          type,
          reason:
            input.reason || (type === "RECEIPT" ? "Lieferung" : "Entnahme"),
        },
      });
      return tagged("StockMovement", [movement.id]);
    }
    case "transfer": {
      if (input.fromId === input.toId)
        throw new StockError("Bitte zwei verschiedene Lagerorte wählen.");
      await activeProduct(tx, input.productId);
      await warehouse(tx, input.fromId);
      await warehouse(tx, input.toId);
      const reference = `UMB-${randomUUID()}`;
      const reason = input.reason || "Umbuchung";
      const out = await tx.stockMovement.create({
        data: {
          productId: input.productId,
          warehouseId: input.fromId,
          quantity: -input.quantity,
          type: "TRANSFER",
          reason,
          reference,
        },
      });
      const into = await tx.stockMovement.create({
        data: {
          productId: input.productId,
          warehouseId: input.toId,
          quantity: input.quantity,
          type: "TRANSFER",
          reason,
          reference,
        },
      });
      return tagged("StockMovement", [out.id, into.id]);
    }
    case "reverse": {
      const original = await tx.stockMovement.findUnique({
        where: { id: input.movementId },
      });
      if (!original) throw new StockError("Die Buchung wurde nicht gefunden.");
      if (original.type === "REVERSAL" || original.type === "SALE")
        throw new StockError("Diese Buchung kann hier nicht storniert werden.");
      if (isLinked(original.reference))
        throw new StockError(
          "Wareneingänge, Inventur- und Veranstaltungsbuchungen werden nicht storniert. Bitte eine Korrektur buchen.",
        );
      const key = movementKey(original);
      if (
        await tx.stockMovement.findFirst({
          where: { reference: reversalRef(key) },
        })
      )
        throw new StockError("Diese Buchung wurde bereits storniert.");
      const rows =
        original.type === "TRANSFER" && original.reference
          ? await tx.stockMovement.findMany({
              where: { reference: original.reference },
              orderBy: { quantity: "asc" },
            })
          : [original];
      const ids: string[] = [];
      // Erst Zugänge zurück an den Quellort, dann Abgänge vom Zielort.
      for (const row of rows) {
        const reversal = await tx.stockMovement.create({
          data: {
            productId: row.productId,
            warehouseId: row.warehouseId,
            quantity: -row.quantity,
            type: "REVERSAL",
            reason: `Storno: ${row.reason}`.slice(0, 200),
            reference: reversalRef(key),
          },
        });
        ids.push(reversal.id);
      }
      return tagged("StockMovement", ids);
    }
    case "order":
      return createOrder(tx, input);
    case "receive":
      return receiveGoods(tx, input);
    case "closeOrder":
      return closeOrder(tx, input.orderId);
    case "inventory":
      return countInventory(tx, input);
  }
}

export async function updateStock(actor: Actor, input: StockInput) {
  if (!can(actor.roles, "stock"))
    throw new StockError("Für diese Aktion fehlt die Berechtigung.");
  return db.$transaction(
    async (tx) => {
      // Lagerbuchungen nacheinander verarbeiten (Storno-Doppelklick, Umbuchung).
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(14072003)`;
      const entries = await record(tx, input);
      await tx.auditLog.createMany({
        data: entries.map(({ entity, id }) => ({
          actorId: actor.id,
          action: input.operation.toUpperCase(),
          entityType: entity,
          entityId: id,
        })),
      });
      return entries.map((entry) => entry.id);
    },
    { isolationLevel: "ReadCommitted", maxWait: 5000, timeout: 15000 },
  );
}

export async function stockOverview() {
  const [products, warehouses, suppliers, categories, totals, recent, ordered] =
    await Promise.all([
      db.product.findMany({
        orderBy: [{ archived: "asc" }, { name: "asc" }],
        include: {
          category: { select: { name: true } },
          supplier: { select: { name: true } },
        },
      }),
      db.warehouse.findMany({ orderBy: { name: "asc" } }),
      db.supplier.findMany({ orderBy: { name: "asc" } }),
      db.productCategory.findMany({
        orderBy: { name: "asc" },
        select: { name: true },
      }),
      db.stockMovement.groupBy({
        by: ["productId", "warehouseId"],
        _sum: { quantity: true },
      }),
      db.stockMovement.findMany({
        orderBy: { createdAt: "desc" },
        take: 40,
        include: {
          product: { select: { name: true, unit: true } },
          warehouse: { select: { name: true } },
        },
      }),
      openOrdered(),
    ]);
  const [reversed, authors] = await Promise.all([
    db.stockMovement.findMany({
      where: {
        reference: { in: recent.map((m) => reversalRef(movementKey(m))) },
      },
      select: { reference: true },
    }),
    db.auditLog.findMany({
      where: {
        entityType: "StockMovement",
        entityId: { in: recent.map((m) => m.id) },
      },
      select: { entityId: true, actor: { select: { name: true } } },
    }),
  ]);
  const reversedRefs = new Set(reversed.map((r) => r.reference));
  const authorById = new Map(
    authors.map((a) => [a.entityId, a.actor?.name ?? null]),
  );
  const quantity = new Map<string, number>();
  for (const row of totals)
    quantity.set(`${row.productId}:${row.warehouseId}`, row._sum.quantity ?? 0);

  const rows = products.map((product) => {
    const byWarehouse = warehouses.map(
      (w) => quantity.get(`${product.id}:${w.id}`) ?? 0,
    );
    const total = byWarehouse.reduce((sum, n) => sum + n, 0);
    return {
      ...product,
      byWarehouse,
      total,
      ordered: ordered.get(product.id) ?? 0,
      low: !product.archived && total < product.minimumStock,
    };
  });
  const active = rows.filter((p) => !p.archived);
  return {
    products: rows,
    warehouses,
    suppliers,
    categories: categories.map((c) => c.name),
    lowCount: active.filter((p) => p.low).length,
    activeCount: active.length,
    valueCents: active.reduce(
      (sum, p) => sum + Math.max(0, p.total) * p.purchasePriceCents,
      0,
    ),
    movements: recent.map((m) => ({
      id: m.id,
      createdAt: m.createdAt,
      type: m.type,
      quantity: m.quantity,
      reason: m.reason,
      product: m.product.name,
      unit: m.product.unit,
      warehouse: m.warehouse.name,
      author: authorById.get(m.id) ?? null,
      reversed: reversedRefs.has(reversalRef(movementKey(m))),
      // Eine Umbuchung wird einmal storniert, über ihre Zugangszeile.
      reversible:
        m.type !== "REVERSAL" &&
        m.type !== "SALE" &&
        !(m.type === "TRANSFER" && m.quantity < 0) &&
        !isLinked(m.reference),
    })),
  };
}
export type StockOverview = Awaited<ReturnType<typeof stockOverview>>;

/** Daten für die Seite „Bestellungen“. */
export async function purchasingOverview() {
  const [stock, orders] = await Promise.all([
    stockOverview(),
    db.purchaseOrder.findMany({
      where: { status: { not: "DRAFT" } },
      orderBy: { createdAt: "desc" },
      take: 40,
      include: {
        supplier: true,
        items: {
          include: {
            product: { select: { name: true, unit: true } },
            receipts: { select: { quantity: true } },
          },
        },
      },
    }),
  ]);
  const authors = await db.auditLog.findMany({
    where: {
      entityType: "PurchaseOrder",
      action: "ORDER",
      entityId: { in: orders.map((o) => o.id) },
    },
    select: { entityId: true, actor: { select: { name: true } } },
  });
  const authorById = new Map(
    authors.map((a) => [a.entityId, a.actor?.name ?? null]),
  );
  const list = orders.map((order) => ({
    id: order.id,
    createdAt: order.createdAt,
    status: order.status,
    open: order.status === "ORDERED" || order.status === "PARTIAL",
    supplier: order.supplier,
    author: authorById.get(order.id) ?? null,
    valueCents: order.items.reduce((s, i) => s + i.quantity * i.priceCents, 0),
    items: order.items
      .map((item) => ({
        id: item.id,
        product: item.product.name,
        unit: item.product.unit,
        quantity: item.quantity,
        received: received(item),
      }))
      .sort((a, b) => a.product.localeCompare(b.product, "de")),
  }));
  const active = stock.products.filter((p) => !p.archived);
  return {
    warehouses: stock.warehouses,
    suppliers: stock.suppliers,
    products: active.map((p) => ({
      id: p.id,
      name: p.name,
      unit: p.unit,
      supplierId: p.supplierId,
      purchasePriceCents: p.purchasePriceCents,
      total: p.total,
      minimumStock: p.minimumStock,
      ordered: p.ordered,
      // Vorschlag: bis zum doppelten Mindestbestand auffüllen,
      // abzüglich dessen, was schon bestellt ist.
      suggestion:
        p.total + p.ordered < p.minimumStock
          ? 2 * p.minimumStock - p.total - p.ordered
          : 0,
    })),
    openOrders: list.filter((o) => o.open),
    closedOrders: list.filter((o) => !o.open).slice(0, 15),
  };
}
export type PurchasingOverview = Awaited<ReturnType<typeof purchasingOverview>>;

/** Daten für die Seite „Inventur“ an einem Lagerort. */
export async function inventoryOverview(warehouseId?: string) {
  const warehouses = await db.warehouse.findMany({ orderBy: { name: "asc" } });
  const current =
    warehouses.find((w) => w.id === warehouseId) ??
    (warehouses.length === 1 ? warehouses[0] : null);
  const [products, sums, past] = await Promise.all([
    db.product.findMany({
      where: { archived: false },
      orderBy: { name: "asc" },
      include: { category: { select: { name: true } } },
    }),
    current
      ? db.stockMovement.groupBy({
          by: ["productId"],
          where: { warehouseId: current.id },
          _sum: { quantity: true },
        })
      : Promise.resolve([]),
    db.inventory.findMany({
      orderBy: { createdAt: "desc" },
      take: 10,
      include: {
        warehouse: { select: { name: true } },
        items: {
          include: { product: { select: { name: true, unit: true } } },
        },
      },
    }),
  ]);
  const authors = await db.auditLog.findMany({
    where: { entityType: "Inventory", entityId: { in: past.map((i) => i.id) } },
    select: { entityId: true, actor: { select: { name: true } } },
  });
  const authorById = new Map(
    authors.map((a) => [a.entityId, a.actor?.name ?? null]),
  );
  const expected = new Map(
    sums.map((s) => [s.productId, s._sum.quantity ?? 0]),
  );
  return {
    warehouses,
    current,
    products: products.map((p) => ({
      id: p.id,
      name: p.name,
      unit: p.unit,
      category: p.category.name,
      expected: expected.get(p.id) ?? 0,
    })),
    past: past.map((inventory) => ({
      id: inventory.id,
      createdAt: inventory.createdAt,
      warehouse: inventory.warehouse.name,
      author: authorById.get(inventory.id) ?? null,
      counted: inventory.items.length,
      differences: inventory.items
        .filter((i) => i.countedQuantity !== i.expectedQuantity)
        .map((i) => ({
          product: i.product.name,
          unit: i.product.unit,
          difference: i.countedQuantity - i.expectedQuantity,
        })),
    })),
  };
}
export type InventoryOverview = Awaited<ReturnType<typeof inventoryOverview>>;
