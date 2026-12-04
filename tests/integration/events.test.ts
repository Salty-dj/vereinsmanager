import { randomUUID } from "node:crypto";
import type { RoleCode } from "@prisma/client";
import { afterAll, beforeAll, expect, test } from "vitest";
import { db } from "../../src/lib/db";
import { eventDetail, updateEvent } from "../../src/lib/events";
import type { EventInput } from "../../src/lib/event-input";
import { updateStock } from "../../src/lib/stock";
import { updateWork } from "../../src/lib/work";

if (
  !new URL(
    process.env.DATABASE_URL ?? "postgresql://localhost/invalid",
  ).pathname.endsWith("_test")
)
  throw new Error(
    "Die Veranstaltungstests benötigen eine getrennte Testdatenbank.",
  );

type Actor = { id: string; roles: RoleCode[] };
const key = randomUUID().slice(0, 8);
let admin: Actor;
let keeper: Actor;
let cashier: Actor;
let lead: Actor;
let other: Actor;
let leadMemberId: string;
let hall: string;
let productId: string;

const eventData = (title: string, managerId: string | null = null) =>
  ({
    operation: "event",
    id: null,
    title,
    type: "Spieltag",
    location: "DEMO Halle",
    startsAt: "2026-12-14T10:00",
    endsAt: "2026-12-14T18:00",
    description: "",
    budget: 10000,
    managerId,
  }) satisfies EventInput;

const stockOf = async () =>
  (
    await db.stockMovement.aggregate({
      where: { productId, warehouseId: hall },
      _sum: { quantity: true },
    })
  )._sum.quantity ?? 0;

beforeAll(async () => {
  const make = async (name: string, roles: RoleCode[]) => {
    const user = await db.user.create({
      data: {
        name: `DEMO ${name} ${key}`,
        email: `va-${name}-${key}@example.test`,
        passwordHash: "unused",
        mustChangePassword: false,
        roles: { create: roles.map((roleId) => ({ roleId })) },
      },
    });
    return { id: user.id, roles };
  };
  [admin, keeper, cashier, lead, other] = await Promise.all([
    make("admin", ["CLUB_ADMIN"]),
    make("lager", ["WAREHOUSE_MANAGER"]),
    make("kasse", ["CASH_MANAGER"]),
    make("leitung", ["MEMBER"]),
    make("andere", ["MEMBER"]),
  ]);
  leadMemberId = (
    await db.member.create({
      data: { firstName: "DEMO", lastName: `Leitung ${key}`, userId: lead.id },
    })
  ).id;
  [hall] = await updateStock(keeper, {
    operation: "warehouse",
    id: null,
    name: `DEMO VA-Halle ${key}`,
  });
  [productId] = await updateStock(keeper, {
    operation: "product",
    id: null,
    name: `DEMO Apfelschorle ${key}`,
    sku: null,
    category: "DEMO Getränke",
    unit: "Flasche",
    purchasePrice: 50,
    salePrice: 150,
    minimumStock: 0,
    supplierId: null,
    archived: false,
  });
  await updateStock(keeper, {
    operation: "movement",
    kind: "receipt",
    productId,
    warehouseId: hall,
    quantity: 20,
    reason: "",
  });
});
afterAll(async () => {
  await db.$disconnect();
});

test("only admins create events; the responsible person may edit but not hand it over", async () => {
  await expect(
    updateEvent(other, eventData(`DEMO Fest ${key}`)),
  ).rejects.toThrow(/Berechtigung/);
  await expect(
    updateEvent(admin, {
      ...eventData(`DEMO Fest ${key}`),
      endsAt: "2026-12-14T09:00",
    }),
  ).rejects.toThrow(/Ende/);
  const id = await updateEvent(admin, eventData(`DEMO Fest ${key}`, leadMemberId));
  await updateEvent(lead, {
    ...eventData(`DEMO Fest neu ${key}`, null),
    id,
  });
  const event = await db.event.findUniqueOrThrow({ where: { id } });
  expect(event).toMatchObject({
    title: `DEMO Fest neu ${key}`,
    managerId: leadMemberId,
    budgetCents: 10000,
  });
  await expect(
    updateEvent(other, { ...eventData("Fremd"), id }),
  ).rejects.toThrow(/Berechtigung/);
});

test("reservations show what is missing, counting other open events", async () => {
  const first = await updateEvent(admin, eventData(`DEMO Erstes ${key}`));
  const second = await updateEvent(admin, eventData(`DEMO Zweites ${key}`));
  const reserve = (actor: Actor, eventId: string, quantity: number) =>
    updateEvent(actor, {
      operation: "reserve",
      eventId,
      productId,
      warehouseId: hall,
      quantity,
    });
  await expect(reserve(other, first, 5)).rejects.toThrow(/Berechtigung/);
  await reserve(keeper, first, 15);
  await reserve(admin, second, 10);

  const detail = (await eventDetail(admin, second))!;
  expect(detail.articles).toHaveLength(1);
  expect(detail.articles[0]).toMatchObject({
    quantity: 10,
    onHand: 20,
    reservedByOthers: 15,
    missing: 5,
    missingCents: 250,
  });
  expect(detail.budget.purchaseCents).toBe(250);

  // Wer weder plant noch Geld verwaltet, sieht keine Artikel und kein Budget.
  const plain = (await eventDetail(other, second))!;
  expect(plain.articles).toEqual([]);
  expect(plain.rights).toMatchObject({ plan: false, money: false });

  // Menge 0 nimmt den Artikel wieder heraus.
  await reserve(admin, second, 0);
  expect((await eventDetail(admin, second))!.articles).toEqual([]);
});

test("expenses and income count against the budget", async () => {
  const id = await updateEvent(admin, eventData(`DEMO Budget ${key}`));
  const entry = (actor: Actor, kind: "expense" | "income", amount: number) =>
    updateEvent(actor, {
      operation: "finance",
      eventId: id,
      kind,
      amount,
      description: "DEMO Brötchen",
      day: "2026-12-14",
    });
  await expect(entry(other, "expense", 100)).rejects.toThrow(/Berechtigung/);
  await entry(cashier, "expense", 4000);
  await entry(cashier, "income", 2500);
  const detail = (await eventDetail(cashier, id))!;
  expect(detail.budget).toMatchObject({
    budgetCents: 10000,
    expenses: 4000,
    income: 2500,
    leftCents: 6000,
  });
  expect(detail.transactions[0].amountCents).toBe(-4000);
  await updateEvent(cashier, {
    operation: "removeFinance",
    transactionId: detail.transactions[0].id,
  });
  expect((await eventDetail(cashier, id))!.budget.expenses).toBe(0);
});

test("closing books what was used, releases reservations and locks planning", async () => {
  const id = await updateEvent(admin, eventData(`DEMO Abschluss ${key}`, leadMemberId));
  await updateEvent(lead, {
    operation: "reserve",
    eventId: id,
    productId,
    warehouseId: hall,
    quantity: 6,
  });
  const before = await stockOf();
  const [reservation] = (await eventDetail(lead, id))!.articles;
  await expect(
    updateEvent(lead, {
      operation: "close",
      eventId: id,
      followUp: "",
      used: [{ id: "fremd", quantity: 1 }],
    }),
  ).rejects.toThrow(/gehört nicht/);
  await updateEvent(lead, {
    operation: "close",
    eventId: id,
    followUp: "DEMO Zu wenig Kuchen",
    used: [{ id: reservation.id, quantity: 4 }],
  });
  expect(await stockOf()).toBe(before - 4);
  const event = await db.event.findUniqueOrThrow({ where: { id } });
  expect(event.closedAt).not.toBeNull();
  expect(event.followUp).toBe("DEMO Zu wenig Kuchen");
  expect(await db.stockReservation.count({ where: { eventId: id } })).toBe(0);

  const movement = await db.stockMovement.findFirstOrThrow({
    where: { reference: `VA-${id}` },
  });
  expect(movement).toMatchObject({ quantity: -4, type: "ISSUE" });
  await expect(
    updateStock(keeper, { operation: "reverse", movementId: movement.id }),
  ).rejects.toThrow(/nicht storniert/);

  await expect(
    updateEvent(lead, {
      operation: "reserve",
      eventId: id,
      productId,
      warehouseId: hall,
      quantity: 1,
    }),
  ).rejects.toThrow(/abgeschlossen/);
  await expect(
    updateEvent(admin, { operation: "delete", eventId: id }),
  ).rejects.toThrow(/Löschen/);
  await expect(
    updateEvent(lead, { operation: "reopen", eventId: id }),
  ).rejects.toThrow(/Berechtigung/);
  await updateEvent(admin, { operation: "reopen", eventId: id });
  expect(
    (await db.event.findUniqueOrThrow({ where: { id } })).closedAt,
  ).toBeNull();
  expect(await stockOf()).toBe(before - 4);
});

test("tasks belong to an event; deleting the event keeps the task", async () => {
  const id = await updateEvent(admin, eventData(`DEMO Löschen ${key}`));
  const taskId = await updateWork(admin, {
    operation: "task",
    id: null,
    title: `DEMO Kuchen organisieren ${key}`,
    description: "",
    assigneeId: other.id,
    dueAt: null,
    highPriority: false,
    eventId: id,
  });
  const forOther = (await eventDetail(other, id))!;
  expect(forOther.tasks.map((t) => t.id)).toEqual([taskId]);
  const forLead = (await eventDetail(lead, id))!;
  expect(forLead.tasks).toEqual([]);

  await updateEvent(admin, { operation: "delete", eventId: id });
  expect(await db.event.findUnique({ where: { id } })).toBeNull();
  expect(
    (await db.task.findUniqueOrThrow({ where: { id: taskId } })).eventId,
  ).toBeNull();
  const audit = await db.auditLog.count({
    where: { action: "EVENT_DELETE", entityId: id, actorId: admin.id },
  });
  expect(audit).toBe(1);
});
