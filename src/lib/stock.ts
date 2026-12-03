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

async function record(tx: Tx, input: StockInput): Promise<string[]> {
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
        return [product.id];
      }
      const product = await tx.product.create({
        data: { ...data, sku: input.sku ?? (await uniqueSku(tx)) },
      });
      return [product.id];
    }
    case "warehouse": {
      const found = input.id
        ? await tx.warehouse.update({
            where: { id: input.id },
            data: { name: input.name },
          })
        : await tx.warehouse.create({ data: { name: input.name } });
      return [found.id];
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
      return [found.id];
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
      return [movement.id];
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
      return [out.id, into.id];
    }
    case "reverse": {
      const original = await tx.stockMovement.findUnique({
        where: { id: input.movementId },
      });
      if (!original) throw new StockError("Die Buchung wurde nicht gefunden.");
      if (original.type === "REVERSAL" || original.type === "SALE")
        throw new StockError("Diese Buchung kann hier nicht storniert werden.");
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
      return ids;
    }
  }
}

export async function updateStock(actor: Actor, input: StockInput) {
  if (!can(actor.roles, "stock"))
    throw new StockError("Für diese Aktion fehlt die Berechtigung.");
  return db.$transaction(
    async (tx) => {
      // Lagerbuchungen nacheinander verarbeiten (Storno-Doppelklick, Umbuchung).
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(14072003)`;
      const ids = await record(tx, input);
      const movement = ["movement", "transfer", "reverse"].includes(
        input.operation,
      );
      await tx.auditLog.createMany({
        data: ids.map((entityId) => ({
          actorId: actor.id,
          action: input.operation.toUpperCase(),
          entityType: movement ? "StockMovement" : "StockMasterData",
          entityId,
        })),
      });
      return ids;
    },
    { isolationLevel: "ReadCommitted", maxWait: 5000, timeout: 15000 },
  );
}

export async function stockOverview() {
  const [products, warehouses, suppliers, categories, totals, recent] =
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
        !(m.type === "TRANSFER" && m.quantity < 0),
    })),
  };
}
export type StockOverview = Awaited<ReturnType<typeof stockOverview>>;
