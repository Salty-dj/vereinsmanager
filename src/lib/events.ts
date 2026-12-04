import type { Prisma, RoleCode } from "@prisma/client";
import { db } from "./db";
import { can } from "./roles";
import { dutyTime, DutyError } from "./duty-input";
import { visibleTasks } from "./work";
import { EventError, shortage, type EventInput } from "./event-input";
export { eventErrorMessage, eventTypes } from "./event-input";

type Actor = { id: string; roles: readonly RoleCode[] };
type Tx = Prisma.TransactionClient;
type Op<K extends EventInput["operation"]> = Extract<
  EventInput,
  { operation: K }
>;
type Access = Awaited<ReturnType<typeof eventAccess>>;
type Entry = { entity: string; id: string };

/** Wer was darf: Verwaltung alles, Lager plant Artikel, Kasse das Geld. */
async function eventAccess(tx: Tx, actor: Actor) {
  const member = await tx.member.findUnique({
    where: { userId: actor.id },
    select: { id: true, active: true },
  });
  return {
    club: can(actor.roles, "club"),
    stock: can(actor.roles, "stock"),
    finance: can(actor.roles, "finance"),
    memberId: member?.active ? member.id : null,
  };
}

function rights(access: Access, event: { managerId: string | null }) {
  const manages =
    access.club ||
    (!!access.memberId && event.managerId === access.memberId);
  return {
    /** Daten der Veranstaltung, Nachbereitungsnotizen. */
    manage: manages,
    /** Artikel reservieren und Verbrauch buchen. */
    plan: manages || access.stock,
    /** Budget, Ausgaben und Einnahmen. */
    money: manages || access.finance,
  };
}

function allowed(ok: boolean): asserts ok {
  if (!ok) throw new EventError("Für diese Aktion fehlt die Berechtigung.");
}

function toTime(value: string) {
  try {
    return dutyTime(value);
  } catch (error) {
    if (error instanceof DutyError) throw new EventError(error.message);
    throw error;
  }
}

async function getEvent(tx: Tx, id: string) {
  const event = await tx.event.findUnique({ where: { id } });
  if (!event) throw new EventError("Die Veranstaltung wurde nicht gefunden.");
  return event;
}

function requireOpen(event: { closedAt: Date | null }) {
  if (event.closedAt)
    throw new EventError(
      "Die Nachbereitung ist abgeschlossen. Bitte erst wieder öffnen.",
    );
}

async function saveEvent(
  tx: Tx,
  access: Access,
  input: Op<"event">,
): Promise<Entry> {
  const startsAt = toTime(input.startsAt);
  const endsAt = toTime(input.endsAt);
  if (endsAt <= startsAt)
    throw new EventError("Das Ende muss nach dem Beginn liegen.");
  if (
    input.managerId &&
    !(await tx.member.findFirst({ where: { id: input.managerId, active: true } }))
  )
    throw new EventError("Die verantwortliche Person wurde nicht gefunden.");
  const data = {
    title: input.title,
    type: input.type,
    location: input.location,
    startsAt,
    endsAt,
    description: input.description,
    budgetCents: input.budget,
    managerId: input.managerId,
  };
  if (input.id) {
    const event = await getEvent(tx, input.id);
    allowed(rights(access, event).manage);
    // Wer nur verantwortlich ist, kann sich nicht selbst austragen lassen.
    if (!access.club) data.managerId = event.managerId;
    await tx.event.update({ where: { id: event.id }, data });
    return { entity: "Event", id: event.id };
  }
  allowed(access.club);
  const event = await tx.event.create({ data });
  return { entity: "Event", id: event.id };
}

async function closeEvent(
  tx: Tx,
  input: Op<"close">,
  event: { id: string; title: string },
): Promise<Entry[]> {
  // Lagerbuchungen nacheinander, wie im Lager.
  await tx.$executeRaw`SELECT pg_advisory_xact_lock(14072003)`;
  const reservations = await tx.stockReservation.findMany({
    where: { eventId: event.id },
  });
  const byId = new Map(reservations.map((r) => [r.id, r]));
  const entries: Entry[] = [];
  for (const line of input.used) {
    const reservation = byId.get(line.id);
    if (!reservation)
      throw new EventError("Ein Artikel gehört nicht zu dieser Veranstaltung.");
    if (line.quantity <= 0) continue;
    const movement = await tx.stockMovement.create({
      data: {
        productId: reservation.productId,
        warehouseId: reservation.warehouseId,
        quantity: -line.quantity,
        type: "ISSUE",
        reason: `Verbrauch: ${event.title}`.slice(0, 200),
        reference: `VA-${event.id}`,
      },
    });
    entries.push({ entity: "StockMovement", id: movement.id });
  }
  await tx.stockReservation.deleteMany({ where: { eventId: event.id } });
  await tx.event.update({
    where: { id: event.id },
    data: { closedAt: new Date(), followUp: input.followUp },
  });
  return [{ entity: "Event", id: event.id }, ...entries];
}

async function record(
  tx: Tx,
  actor: Actor,
  input: EventInput,
): Promise<Entry[]> {
  const access = await eventAccess(tx, actor);
  switch (input.operation) {
    case "event":
      return [await saveEvent(tx, access, input)];
    case "delete": {
      allowed(access.club);
      const event = await getEvent(tx, input.eventId);
      const [reservations, transactions] = await Promise.all([
        tx.stockReservation.count({ where: { eventId: event.id } }),
        tx.financeTransaction.count({ where: { eventId: event.id } }),
      ]);
      if (reservations || transactions || event.closedAt)
        throw new EventError(
          "Löschen geht nur ohne reservierte Artikel, Buchungen und Nachbereitung.",
        );
      // Dienste und Aufgaben bleiben, sie verlieren nur die Zuordnung.
      await tx.event.delete({ where: { id: event.id } });
      return [{ entity: "Event", id: event.id }];
    }
    case "reserve": {
      const event = await getEvent(tx, input.eventId);
      allowed(rights(access, event).plan);
      requireOpen(event);
      const [product, warehouse] = await Promise.all([
        tx.product.findFirst({
          where: { id: input.productId, archived: false },
        }),
        tx.warehouse.findUnique({ where: { id: input.warehouseId } }),
      ]);
      if (!product || !warehouse)
        throw new EventError("Artikel oder Lagerort wurde nicht gefunden.");
      const key = {
        productId_warehouseId_eventId: {
          productId: product.id,
          warehouseId: warehouse.id,
          eventId: event.id,
        },
      };
      if (input.quantity === 0) {
        await tx.stockReservation.deleteMany({
          where: key.productId_warehouseId_eventId,
        });
        return [{ entity: "Event", id: event.id }];
      }
      const reservation = await tx.stockReservation.upsert({
        where: key,
        create: { ...key.productId_warehouseId_eventId, quantity: input.quantity },
        update: { quantity: input.quantity },
      });
      return [{ entity: "StockReservation", id: reservation.id }];
    }
    case "unreserve": {
      const reservation = await tx.stockReservation.findUnique({
        where: { id: input.reservationId },
        include: { event: true },
      });
      if (!reservation)
        throw new EventError("Die Reservierung wurde nicht gefunden.");
      allowed(rights(access, reservation.event).plan);
      requireOpen(reservation.event);
      await tx.stockReservation.delete({ where: { id: reservation.id } });
      return [{ entity: "StockReservation", id: reservation.id }];
    }
    case "finance": {
      const event = await getEvent(tx, input.eventId);
      allowed(rights(access, event).money);
      const entry = await tx.financeTransaction.create({
        data: {
          eventId: event.id,
          amountCents: input.kind === "expense" ? -input.amount : input.amount,
          costCenter: "Veranstaltung",
          description: input.description,
          bookedAt: toTime(`${input.day}T12:00`),
        },
      });
      return [{ entity: "FinanceTransaction", id: entry.id }];
    }
    case "removeFinance": {
      const entry = await tx.financeTransaction.findUnique({
        where: { id: input.transactionId },
        include: { event: true },
      });
      if (!entry?.event)
        throw new EventError("Die Buchung wurde nicht gefunden.");
      allowed(rights(access, entry.event).money);
      if (entry.cashSessionId)
        throw new EventError(
          "Buchungen aus einem Kassenabschluss können nicht entfernt werden.",
        );
      await tx.financeTransaction.delete({ where: { id: entry.id } });
      return [{ entity: "FinanceTransaction", id: entry.id }];
    }
    case "followUp": {
      const event = await getEvent(tx, input.eventId);
      allowed(rights(access, event).manage);
      await tx.event.update({
        where: { id: event.id },
        data: { followUp: input.followUp },
      });
      return [{ entity: "Event", id: event.id }];
    }
    case "close": {
      const event = await getEvent(tx, input.eventId);
      allowed(rights(access, event).plan);
      requireOpen(event);
      return closeEvent(tx, input, event);
    }
    case "reopen": {
      allowed(access.club);
      const event = await getEvent(tx, input.eventId);
      await tx.event.update({
        where: { id: event.id },
        data: { closedAt: null },
      });
      return [{ entity: "Event", id: event.id }];
    }
  }
}

/** Speichert eine Änderung an einer Veranstaltung; gibt die Veranstaltung zurück. */
export async function updateEvent(actor: Actor, input: EventInput) {
  return db.$transaction(
    async (tx) => {
      const entries = await record(tx, actor, input);
      await tx.auditLog.createMany({
        data: entries.map(({ entity, id }) => ({
          actorId: actor.id,
          action: `EVENT_${input.operation.toUpperCase()}`,
          entityType: entity,
          entityId: id,
        })),
      });
      return "eventId" in input ? input.eventId : entries[0].id;
    },
    { isolationLevel: "ReadCommitted", maxWait: 5000, timeout: 15000 },
  );
}

export type EventFilter = "planned" | "followUp" | "closed";

const staffing = (shifts: { requiredHelpers: number; _count: { assignments: number } }[]) => ({
  required: shifts.reduce((sum, s) => sum + s.requiredHelpers, 0),
  assigned: shifts.reduce(
    (sum, s) => sum + Math.min(s._count.assignments, s.requiredHelpers),
    0,
  ),
});

/** Liste für /veranstaltungen. */
export async function eventList(actor: Actor, filter: EventFilter) {
  const access = await eventAccess(db, actor);
  const now = new Date();
  const where: Prisma.EventWhereInput =
    filter === "closed"
      ? { closedAt: { not: null } }
      : filter === "followUp"
        ? { closedAt: null, endsAt: { lt: now } }
        : { closedAt: null, endsAt: { gte: now } };
  const [events, followUpCount] = await Promise.all([
    db.event.findMany({
      where,
      orderBy: { startsAt: filter === "planned" ? "asc" : "desc" },
      take: 100,
      include: {
        manager: { select: { firstName: true, lastName: true } },
        shifts: {
          where: { status: { not: "CANCELLED" } },
          select: {
            requiredHelpers: true,
            _count: { select: { assignments: true } },
          },
        },
        _count: { select: { reservations: true } },
        tasks: { where: { status: { not: "DONE" } }, select: { id: true } },
      },
    }),
    db.event.count({ where: { closedAt: null, endsAt: { lt: now } } }),
  ]);
  return {
    club: access.club,
    followUpCount,
    events: events.map((e) => ({
      id: e.id,
      title: e.title,
      type: e.type,
      location: e.location,
      startsAt: e.startsAt,
      endsAt: e.endsAt,
      closedAt: e.closedAt,
      manager: e.manager
        ? `${e.manager.firstName} ${e.manager.lastName}`
        : null,
      staffing: staffing(e.shifts),
      shiftCount: e.shifts.length,
      openTasks: e.tasks.length,
      reservations: e._count.reservations,
    })),
  };
}
export type EventList = Awaited<ReturnType<typeof eventList>>;

/** Alles zu einer Veranstaltung, je nach Rechten. */
export async function eventDetail(actor: Actor, id: string) {
  const access = await eventAccess(db, actor);
  const event = await db.event.findUnique({
    where: { id },
    include: { manager: { select: { firstName: true, lastName: true } } },
  });
  if (!event) return null;
  const can = rights(access, event);
  const [shifts, tasks, reservations, transactions] = await Promise.all([
    db.dutyShift.findMany({
      where: { eventId: id },
      orderBy: [{ startsAt: "asc" }, { id: "asc" }],
      include: {
        type: {
          select: { name: true, checklistTemplate: { select: { title: true } } },
        },
        team: { select: { name: true } },
        _count: { select: { assignments: true } },
        checklists: {
          select: {
            id: true,
            completedAt: true,
            template: { select: { title: true } },
          },
        },
      },
    }),
    db.task.findMany({
      where: { eventId: id, ...visibleTasks(actor) },
      orderBy: [{ status: "asc" }, { dueAt: "asc" }],
      select: {
        id: true,
        title: true,
        status: true,
        dueAt: true,
        highPriority: true,
        assignee: { select: { name: true } },
      },
    }),
    can.plan || can.money
      ? db.stockReservation.findMany({
          where: { eventId: id },
          include: {
            product: {
              select: {
                name: true,
                unit: true,
                purchasePriceCents: true,
                supplier: { select: { name: true } },
              },
            },
            warehouse: { select: { name: true } },
          },
          orderBy: { product: { name: "asc" } },
        })
      : [],
    can.money
      ? db.financeTransaction.findMany({
          where: { eventId: id },
          orderBy: { bookedAt: "asc" },
        })
      : [],
  ]);

  const productIds = reservations.map((r) => r.productId);
  const [stockRows, otherRows] = productIds.length
    ? await Promise.all([
        db.stockMovement.groupBy({
          by: ["productId", "warehouseId"],
          where: { productId: { in: productIds } },
          _sum: { quantity: true },
        }),
        db.stockReservation.groupBy({
          by: ["productId", "warehouseId"],
          where: {
            productId: { in: productIds },
            eventId: { not: id },
            event: { closedAt: null },
          },
          _sum: { quantity: true },
        }),
      ])
    : [[], []];
  const sumOf = (rows: typeof stockRows) =>
    new Map(
      rows.map((r) => [`${r.productId}:${r.warehouseId}`, r._sum.quantity ?? 0]),
    );
  const stock = sumOf(stockRows);
  const others = sumOf(otherRows);
  const articles = reservations.map((r) => {
    const key = `${r.productId}:${r.warehouseId}`;
    const onHand = stock.get(key) ?? 0;
    const reservedByOthers = others.get(key) ?? 0;
    const missing = shortage(r.quantity, onHand, reservedByOthers);
    return {
      id: r.id,
      productId: r.productId,
      warehouseId: r.warehouseId,
      product: r.product.name,
      unit: r.product.unit,
      supplier: r.product.supplier?.name ?? null,
      warehouse: r.warehouse.name,
      quantity: r.quantity,
      onHand,
      reservedByOthers,
      missing,
      valueCents: r.quantity * r.product.purchasePriceCents,
      missingCents: missing * r.product.purchasePriceCents,
    };
  });

  const expenses = transactions
    .filter((t) => t.amountCents < 0)
    .reduce((sum, t) => sum - t.amountCents, 0);
  const income = transactions
    .filter((t) => t.amountCents > 0)
    .reduce((sum, t) => sum + t.amountCents, 0);
  const purchaseCents = articles.reduce((sum, a) => sum + a.missingCents, 0);

  const open = !event.closedAt;
  const [products, warehouses, members] = await Promise.all([
    can.plan && open
      ? db.product.findMany({
          where: { archived: false },
          orderBy: { name: "asc" },
          select: { id: true, name: true, unit: true },
        })
      : [],
    can.plan && open
      ? db.warehouse.findMany({
          orderBy: { name: "asc" },
          select: { id: true, name: true },
        })
      : [],
    access.club
      ? db.member.findMany({
          where: { active: true },
          orderBy: [{ lastName: "asc" }, { firstName: "asc" }],
          select: { id: true, firstName: true, lastName: true },
        })
      : [],
  ]);

  return {
    event: {
      ...event,
      manager: event.manager
        ? `${event.manager.firstName} ${event.manager.lastName}`
        : null,
    },
    rights: { ...can, club: access.club },
    shifts: shifts.map((s) => ({
      id: s.id,
      type: s.type.name,
      team: s.team?.name ?? null,
      location: s.location,
      startsAt: s.startsAt,
      endsAt: s.endsAt,
      status: s.status,
      required: s.requiredHelpers,
      assigned: s._count.assignments,
      plannedChecklist: s.type.checklistTemplate?.title ?? null,
      checklists: s.checklists.map((c) => ({
        id: c.id,
        title: c.template.title,
        done: !!c.completedAt,
      })),
    })),
    staffing: staffing(
      shifts
        .filter((s) => s.status !== "CANCELLED")
        .map((s) => ({
          requiredHelpers: s.requiredHelpers,
          _count: s._count,
        })),
    ),
    tasks,
    articles,
    transactions: transactions.map((t) => ({
      id: t.id,
      amountCents: t.amountCents,
      description: t.description,
      bookedAt: t.bookedAt,
      fromTill: !!t.cashSessionId,
    })),
    budget: {
      budgetCents: event.budgetCents,
      expenses,
      income,
      purchaseCents,
      reservedValueCents: articles.reduce((sum, a) => sum + a.valueCents, 0),
      leftCents: event.budgetCents - expenses - purchaseCents,
    },
    products,
    warehouses,
    members: members.map((m) => ({
      id: m.id,
      name: `${m.firstName} ${m.lastName}`,
    })),
  };
}
export type EventDetail = NonNullable<Awaited<ReturnType<typeof eventDetail>>>;
