import type { PaymentType, Prisma, RoleCode } from "@prisma/client";
import { db } from "./db";
import { can } from "./roles";
import { dutyTime, DutyError } from "./duty-input";
import {
  costCenters,
  expectedCash,
  monthRange,
  paymentLabels,
  TillError,
  type TillInput,
} from "./till-input";
export { tillErrorMessage } from "./till-input";

type Actor = { id: string; roles: readonly RoleCode[] };
type Tx = Prisma.TransactionClient;
type Op<K extends TillInput["operation"]> = Extract<
  TillInput,
  { operation: K }
>;
type Entry = { entity: string; id: string };

const access = (actor: Actor) => ({
  /** Theke: öffnen, verkaufen, stornieren, abschließen. */
  till: can(actor.roles, "till"),
  /** Finanzen: Buchungen und Auswertungen. */
  finance: can(actor.roles, "finance"),
});

function allowed(ok: boolean): asserts ok {
  if (!ok) throw new TillError("Für diese Aktion fehlt die Berechtigung.");
}

function toTime(value: string) {
  try {
    return dutyTime(value);
  } catch (error) {
    if (error instanceof DutyError) throw new TillError(error.message);
    throw error;
  }
}

const euro = (cents: number) =>
  (cents / 100).toLocaleString("de-DE", {
    style: "currency",
    currency: "EUR",
  });

/** Sperrt die Kasse für die Dauer der Buchung, damit Verkauf und Abschluss nicht kollidieren. */
async function lockedSession(tx: Tx, sessionId: string) {
  await tx.$queryRaw`SELECT id FROM "CashSession" WHERE id = ${sessionId} FOR UPDATE`;
  const session = await tx.cashSession.findUnique({
    where: { id: sessionId },
    include: { warehouse: { select: { name: true } } },
  });
  if (!session) throw new TillError("Die Kasse wurde nicht gefunden.");
  if (session.closedAt)
    throw new TillError("Diese Kasse ist bereits abgeschlossen.");
  if (!session.warehouseId)
    throw new TillError("Diese Kasse hat keinen Lagerort.");
  return { ...session, warehouseId: session.warehouseId };
}

async function openTill(
  tx: Tx,
  actor: Actor,
  input: Op<"open">,
): Promise<Entry[]> {
  const warehouse = await tx.warehouse.findUnique({
    where: { id: input.warehouseId },
  });
  if (!warehouse) throw new TillError("Der Lagerort wurde nicht gefunden.");
  if (
    await tx.cashSession.findFirst({
      where: { warehouseId: warehouse.id, closedAt: null },
    })
  )
    throw new TillError("An diesem Lagerort ist schon eine Kasse offen.");
  if (input.eventId) {
    const event = await tx.event.findUnique({ where: { id: input.eventId } });
    if (!event) throw new TillError("Die Veranstaltung wurde nicht gefunden.");
    if (event.closedAt)
      throw new TillError("Diese Veranstaltung ist bereits abgeschlossen.");
  }
  const session = await tx.cashSession.create({
    data: {
      warehouseId: warehouse.id,
      eventId: input.eventId,
      openingCents: input.opening,
      openedById: actor.id,
    },
  });
  return [{ entity: "CashSession", id: session.id }];
}

async function sell(
  tx: Tx,
  actor: Actor,
  input: Op<"sell">,
): Promise<Entry[]> {
  const earlier = await tx.sale.findUnique({
    where: { idempotencyKey: input.idempotencyKey },
  });
  // Doppelt abgeschickt (z. B. schlechtes Netz): nichts zweimal buchen.
  if (earlier) return [];
  const session = await lockedSession(tx, input.sessionId);
  const ids = input.lines.map((l) => l.id);
  if (new Set(ids).size !== ids.length)
    throw new TillError("Ein Artikel steht doppelt im Warenkorb.");
  const products = await tx.product.findMany({
    where: { id: { in: ids }, archived: false },
  });
  if (products.length !== ids.length)
    throw new TillError(
      "Ein Artikel wurde nicht gefunden oder ist archiviert. Bitte Seite neu laden.",
    );
  const byId = new Map(products.map((p) => [p.id, p]));
  const stock = await tx.stockMovement.groupBy({
    by: ["productId"],
    where: { productId: { in: ids }, warehouseId: session.warehouseId },
    _sum: { quantity: true },
  });
  const onHand = new Map(stock.map((s) => [s.productId, s._sum.quantity ?? 0]));
  for (const line of input.lines) {
    const product = byId.get(line.id)!;
    const available = onHand.get(line.id) ?? 0;
    if (line.quantity > available)
      throw new TillError(
        `Nicht genug Bestand bei „${product.name}“: noch ${Math.max(0, available)} ${product.unit} in ${session.warehouse?.name ?? "diesem Lager"}.`,
      );
  }
  const total = input.lines.reduce(
    (sum, l) => sum + l.quantity * byId.get(l.id)!.salePriceCents,
    0,
  );
  const given = input.payment === "CASH" ? input.given : null;
  if (given !== null && given < total)
    throw new TillError(
      `Der gegebene Betrag ist kleiner als die Summe von ${euro(total)}.`,
    );
  const sale = await tx.sale.create({
    data: {
      idempotencyKey: input.idempotencyKey,
      cashSessionId: session.id,
      eventId: session.eventId,
      payment: input.payment,
      totalCents: total,
      givenCents: given,
      sellerId: actor.id,
      items: {
        create: input.lines.map((l) => {
          const product = byId.get(l.id)!;
          return {
            productId: product.id,
            nameSnapshot: product.name,
            quantity: l.quantity,
            unitPriceCents: product.salePriceCents,
          };
        }),
      },
    },
  });
  await tx.stockMovement.createMany({
    data: input.lines.map((l) => ({
      productId: l.id,
      warehouseId: session.warehouseId,
      quantity: -l.quantity,
      type: "SALE" as const,
      reason: "Verkauf an der Theke",
      reference: `VK-${sale.id}`,
    })),
  });
  return [{ entity: "Sale", id: sale.id }];
}

async function cancel(
  tx: Tx,
  actor: Actor,
  input: Op<"cancel">,
): Promise<Entry[]> {
  const found = await tx.sale.findUnique({ where: { id: input.saleId } });
  if (!found) throw new TillError("Der Verkauf wurde nicht gefunden.");
  let session;
  try {
    session = await lockedSession(tx, found.cashSessionId);
  } catch (error) {
    if (error instanceof TillError && error.message.includes("abgeschlossen"))
      throw new TillError(
        "Nach dem Kassenabschluss kann nicht mehr storniert werden.",
      );
    throw error;
  }
  const sale = await tx.sale.findUniqueOrThrow({
    where: { id: found.id },
    include: { items: true },
  });
  if (sale.status !== "COMPLETED")
    throw new TillError("Dieser Verkauf ist bereits storniert.");
  await tx.sale.update({
    where: { id: sale.id },
    data: {
      status: "CANCELLED",
      cancelledAt: new Date(),
      cancellationReason: input.reason,
      cancelledById: actor.id,
    },
  });
  await tx.stockMovement.createMany({
    data: sale.items.map((item) => ({
      productId: item.productId,
      warehouseId: session.warehouseId,
      quantity: item.quantity,
      type: "REVERSAL" as const,
      reason: `Storno Verkauf: ${input.reason}`.slice(0, 200),
      reference: `VK-${sale.id}`,
    })),
  });
  return [{ entity: "Sale", id: sale.id }];
}

function totals(
  sales: { payment: PaymentType; totalCents: number; status: string }[],
) {
  const done = sales.filter((s) => s.status === "COMPLETED");
  const by = (payment: PaymentType) =>
    done
      .filter((s) => s.payment === payment)
      .reduce((sum, s) => sum + s.totalCents, 0);
  return {
    count: done.length,
    cancelled: sales.length - done.length,
    cash: by("CASH"),
    card: by("CARD"),
    other: by("OTHER"),
    total: done.reduce((sum, s) => sum + s.totalCents, 0),
  };
}

async function closeTill(
  tx: Tx,
  actor: Actor,
  input: Op<"close">,
): Promise<Entry[]> {
  const session = await lockedSession(tx, input.sessionId);
  const sales = await tx.sale.findMany({
    where: { cashSessionId: session.id },
    select: { payment: true, totalCents: true, status: true },
  });
  const sum = totals(sales);
  const expected = expectedCash(session.openingCents, sales);
  const closedAt = new Date();
  await tx.cashSession.update({
    where: { id: session.id },
    data: {
      closedAt,
      closedById: actor.id,
      countedCents: input.counted,
      expectedCents: expected,
      note: input.note,
    },
  });
  const entries: Entry[] = [{ entity: "CashSession", id: session.id }];
  const place = session.warehouse?.name ?? "Theke";
  if (sum.total > 0) {
    const parts = (["cash", "card", "other"] as const)
      .filter((k) => sum[k] > 0)
      .map(
        (k) =>
          `${paymentLabels[k === "cash" ? "CASH" : k === "card" ? "CARD" : "OTHER"]} ${euro(sum[k])}`,
      );
    const entry = await tx.financeTransaction.create({
      data: {
        amountCents: sum.total,
        costCenter: "Theke",
        description: `Thekenverkauf ${place} (${parts.join(", ")})`,
        bookedAt: closedAt,
        eventId: session.eventId,
        cashSessionId: session.id,
      },
    });
    entries.push({ entity: "FinanceTransaction", id: entry.id });
  }
  const difference = input.counted - expected;
  if (difference !== 0) {
    const entry = await tx.financeTransaction.create({
      data: {
        amountCents: difference,
        costCenter: "Theke",
        description: `Kassendifferenz ${place} (${difference < 0 ? "Fehlbetrag" : "Überschuss"})`,
        bookedAt: closedAt,
        eventId: session.eventId,
        cashSessionId: session.id,
      },
    });
    entries.push({ entity: "FinanceTransaction", id: entry.id });
  }
  return entries;
}

async function record(
  tx: Tx,
  actor: Actor,
  input: TillInput,
): Promise<Entry[]> {
  const can = access(actor);
  switch (input.operation) {
    case "open":
      allowed(can.till);
      return openTill(tx, actor, input);
    case "sell":
      allowed(can.till);
      return sell(tx, actor, input);
    case "cancel":
      allowed(can.till);
      return cancel(tx, actor, input);
    case "close":
      allowed(can.till);
      return closeTill(tx, actor, input);
    case "entry": {
      allowed(can.finance);
      if (
        input.eventId &&
        !(await tx.event.findUnique({ where: { id: input.eventId } }))
      )
        throw new TillError("Die Veranstaltung wurde nicht gefunden.");
      const entry = await tx.financeTransaction.create({
        data: {
          amountCents: input.kind === "expense" ? -input.amount : input.amount,
          costCenter: input.costCenter,
          description: input.description,
          bookedAt: toTime(`${input.day}T12:00`),
          eventId: input.eventId,
        },
      });
      return [{ entity: "FinanceTransaction", id: entry.id }];
    }
    case "removeEntry": {
      allowed(can.finance);
      const entry = await tx.financeTransaction.findUnique({
        where: { id: input.transactionId },
      });
      if (!entry) throw new TillError("Die Buchung wurde nicht gefunden.");
      if (entry.cashSessionId)
        throw new TillError(
          "Buchungen aus einem Kassenabschluss können nicht gelöscht werden.",
        );
      await tx.financeTransaction.delete({ where: { id: entry.id } });
      return [{ entity: "FinanceTransaction", id: entry.id }];
    }
  }
}

const actionName = (op: TillInput["operation"]) =>
  op === "entry" || op === "removeEntry"
    ? `FINANCE_${op.toUpperCase()}`
    : `TILL_${op.toUpperCase()}`;

/** Speichert eine Theken- oder Finanzaktion; gibt die betroffene ID zurück. */
export async function updateTill(actor: Actor, input: TillInput) {
  try {
    return await db.$transaction(
      async (tx) => {
        const entries = await record(tx, actor, input);
        if (entries.length)
          await tx.auditLog.createMany({
            data: entries.map(({ entity, id }) => ({
              actorId: actor.id,
              action: actionName(input.operation),
              entityType: entity,
              entityId: id,
            })),
          });
        return entries[0]?.id ?? null;
      },
      { isolationLevel: "ReadCommitted", maxWait: 5000, timeout: 15000 },
    );
  } catch (error) {
    // Gleichzeitig doppelt abgeschickt: der erste Verkauf zählt.
    if (
      input.operation === "sell" &&
      (error as { code?: string })?.code === "P2002" &&
      (await db.sale.findUnique({
        where: { idempotencyKey: input.idempotencyKey },
      }))
    )
      return null;
    throw error;
  }
}

/** Übersicht für /theke. */
export async function tillOverview(actor: Actor) {
  const can = access(actor);
  allowed(can.till);
  const startOfDay = new Date(Date.now() - 12 * 3_600_000);
  const [open, closed, warehouses, events] = await Promise.all([
    db.cashSession.findMany({
      where: { closedAt: null },
      orderBy: { openedAt: "asc" },
      include: {
        warehouse: { select: { name: true } },
        event: { select: { title: true } },
        openedBy: { select: { name: true } },
        sales: { select: { payment: true, totalCents: true, status: true } },
      },
    }),
    db.cashSession.findMany({
      where: { closedAt: { not: null } },
      orderBy: { closedAt: "desc" },
      take: 10,
      include: {
        warehouse: { select: { name: true } },
        event: { select: { title: true } },
        closedBy: { select: { name: true } },
        sales: { select: { payment: true, totalCents: true, status: true } },
      },
    }),
    db.warehouse.findMany({ orderBy: { name: "asc" } }),
    db.event.findMany({
      where: { closedAt: null, endsAt: { gte: startOfDay } },
      orderBy: { startsAt: "asc" },
      take: 30,
      select: { id: true, title: true, startsAt: true },
    }),
  ]);
  const busy = new Set(open.map((s) => s.warehouseId));
  return {
    finance: can.finance,
    open: open.map((s) => ({
      id: s.id,
      openedAt: s.openedAt,
      warehouse: s.warehouse?.name ?? "–",
      event: s.event?.title ?? null,
      openedBy: s.openedBy?.name ?? null,
      totals: totals(s.sales),
    })),
    closed: closed.map((s) => ({
      id: s.id,
      openedAt: s.openedAt,
      closedAt: s.closedAt!,
      warehouse: s.warehouse?.name ?? "–",
      event: s.event?.title ?? null,
      closedBy: s.closedBy?.name ?? null,
      totals: totals(s.sales),
      differenceCents: (s.countedCents ?? 0) - (s.expectedCents ?? 0),
    })),
    warehouses: warehouses.map((w) => ({
      id: w.id,
      name: w.name,
      busy: busy.has(w.id),
    })),
    events,
  };
}
export type TillOverview = Awaited<ReturnType<typeof tillOverview>>;

/** Kassenansicht für /theke/<id>: Artikel, Warenkorb, Verkäufe, Abschluss. */
export async function tillDetail(actor: Actor, id: string) {
  const can = access(actor);
  allowed(can.till);
  const session = await db.cashSession.findUnique({
    where: { id },
    include: {
      warehouse: { select: { id: true, name: true } },
      event: { select: { id: true, title: true } },
      openedBy: { select: { name: true } },
      closedBy: { select: { name: true } },
      sales: {
        orderBy: { createdAt: "desc" },
        include: {
          items: { orderBy: { nameSnapshot: "asc" } },
          seller: { select: { name: true } },
          cancelledBy: { select: { name: true } },
        },
      },
    },
  });
  if (!session) return null;
  const [products, stock] = await Promise.all([
    session.closedAt
      ? []
      : db.product.findMany({
          where: { archived: false, salePriceCents: { gt: 0 } },
          orderBy: [{ category: { name: "asc" } }, { name: "asc" }],
          include: { category: { select: { name: true } } },
        }),
    session.warehouseId && !session.closedAt
      ? db.stockMovement.groupBy({
          by: ["productId"],
          where: { warehouseId: session.warehouseId },
          _sum: { quantity: true },
        })
      : [],
  ]);
  const onHand = new Map(stock.map((s) => [s.productId, s._sum.quantity ?? 0]));
  const sum = totals(session.sales);
  const sold = new Map<string, { name: string; quantity: number; cents: number }>();
  for (const sale of session.sales)
    if (sale.status === "COMPLETED")
      for (const item of sale.items) {
        const row = sold.get(item.productId) ?? {
          name: item.nameSnapshot,
          quantity: 0,
          cents: 0,
        };
        row.quantity += item.quantity;
        row.cents += item.quantity * item.unitPriceCents;
        sold.set(item.productId, row);
      }
  return {
    finance: can.finance,
    session: {
      id: session.id,
      openedAt: session.openedAt,
      closedAt: session.closedAt,
      openingCents: session.openingCents,
      countedCents: session.countedCents,
      expectedCents:
        session.expectedCents ??
        expectedCash(session.openingCents, session.sales),
      note: session.note,
      warehouse: session.warehouse?.name ?? "–",
      event: session.event,
      openedBy: session.openedBy?.name ?? null,
      closedBy: session.closedBy?.name ?? null,
    },
    totals: sum,
    products: products.map((p) => ({
      id: p.id,
      name: p.name,
      unit: p.unit,
      category: p.category.name,
      priceCents: p.salePriceCents,
      onHand: Math.max(0, onHand.get(p.id) ?? 0),
    })),
    sold: [...sold.values()].sort((a, b) => b.cents - a.cents),
    sales: session.sales.map((s) => ({
      id: s.id,
      createdAt: s.createdAt,
      payment: s.payment,
      totalCents: s.totalCents,
      givenCents: s.givenCents,
      cancelled: s.status === "CANCELLED",
      cancellationReason: s.cancellationReason,
      seller: s.seller?.name ?? null,
      cancelledBy: s.cancelledBy?.name ?? null,
      items: s.items.map((i) => ({
        name: i.nameSnapshot,
        quantity: i.quantity,
      })),
    })),
  };
}
export type TillDetail = NonNullable<Awaited<ReturnType<typeof tillDetail>>>;

/** Monatsübersicht für /finanzen. */
export async function financeOverview(actor: Actor, month: string) {
  allowed(access(actor).finance);
  const range = monthRange(month);
  if (!range) throw new TillError("Ungültiger Monat.");
  const from = toTime(range.from);
  const to = toTime(range.to);
  const [transactions, balance, sessions, items, events, centers] =
    await Promise.all([
      db.financeTransaction.findMany({
        where: { bookedAt: { gte: from, lt: to } },
        orderBy: [{ bookedAt: "desc" }, { createdAt: "desc" }],
        include: { event: { select: { id: true, title: true } } },
      }),
      db.financeTransaction.aggregate({ _sum: { amountCents: true } }),
      db.cashSession.findMany({
        where: { closedAt: { gte: from, lt: to } },
        orderBy: { closedAt: "desc" },
        include: {
          warehouse: { select: { name: true } },
          sales: { select: { payment: true, totalCents: true, status: true } },
        },
      }),
      db.saleItem.findMany({
        where: {
          sale: { status: "COMPLETED", createdAt: { gte: from, lt: to } },
        },
        select: {
          productId: true,
          nameSnapshot: true,
          quantity: true,
          unitPriceCents: true,
          product: { select: { unit: true, purchasePriceCents: true } },
        },
      }),
      db.event.findMany({
        orderBy: { startsAt: "desc" },
        take: 40,
        select: { id: true, title: true, startsAt: true },
      }),
      db.financeTransaction.findMany({
        distinct: ["costCenter"],
        select: { costCenter: true },
        take: 50,
      }),
    ]);
  const income = transactions
    .filter((t) => t.amountCents > 0)
    .reduce((s, t) => s + t.amountCents, 0);
  const expenses = transactions
    .filter((t) => t.amountCents < 0)
    .reduce((s, t) => s - t.amountCents, 0);
  const byCenter = new Map<string, { income: number; expenses: number }>();
  for (const t of transactions) {
    const row = byCenter.get(t.costCenter) ?? { income: 0, expenses: 0 };
    if (t.amountCents > 0) row.income += t.amountCents;
    else row.expenses -= t.amountCents;
    byCenter.set(t.costCenter, row);
  }
  const products = new Map<
    string,
    { name: string; unit: string; quantity: number; cents: number; costCents: number }
  >();
  for (const item of items) {
    const row = products.get(item.productId) ?? {
      name: item.nameSnapshot,
      unit: item.product.unit,
      quantity: 0,
      cents: 0,
      costCents: 0,
    };
    row.quantity += item.quantity;
    row.cents += item.quantity * item.unitPriceCents;
    row.costCents += item.quantity * item.product.purchasePriceCents;
    products.set(item.productId, row);
  }
  const tillTotals = totals(sessions.flatMap((s) => s.sales));
  return {
    month,
    previous: range.previous,
    next: range.next,
    income,
    expenses,
    resultCents: income - expenses,
    balanceCents: balance._sum.amountCents ?? 0,
    transactions: transactions.map((t) => ({
      id: t.id,
      amountCents: t.amountCents,
      costCenter: t.costCenter,
      description: t.description,
      bookedAt: t.bookedAt,
      event: t.event,
      fromTill: !!t.cashSessionId,
      cashSessionId: t.cashSessionId,
    })),
    centers: [...byCenter.entries()]
      .map(([name, v]) => ({ name, ...v }))
      .sort((a, b) => a.name.localeCompare(b.name, "de")),
    sessions: sessions.map((s) => {
      const sum = totals(s.sales);
      return {
        id: s.id,
        closedAt: s.closedAt!,
        warehouse: s.warehouse?.name ?? "–",
        totalCents: sum.total,
        differenceCents: (s.countedCents ?? 0) - (s.expectedCents ?? 0),
      };
    }),
    till: tillTotals,
    products: [...products.values()].sort((a, b) => b.cents - a.cents),
    events,
    costCenterOptions: [
      ...new Set([
        ...centers.map((c) => c.costCenter),
        ...costCenters,
      ]),
    ].sort((a, b) => a.localeCompare(b, "de")),
  };
}
export type FinanceOverview = Awaited<ReturnType<typeof financeOverview>>;
