import { randomUUID } from "node:crypto";
import type { RoleCode } from "@prisma/client";
import { afterAll, beforeAll, expect, test } from "vitest";
import { db } from "../../src/lib/db";
import { updateStock } from "../../src/lib/stock";
import { financeOverview, tillDetail, updateTill } from "../../src/lib/till";
import type { TillInput } from "../../src/lib/till-input";

if (
  !new URL(
    process.env.DATABASE_URL ?? "postgresql://localhost/invalid",
  ).pathname.endsWith("_test")
)
  throw new Error("Die Thekentests benötigen eine getrennte Testdatenbank.");

type Actor = { id: string; roles: RoleCode[] };
const key = randomUUID().slice(0, 8);
let admin: Actor;
let keeper: Actor;
let cashier: Actor;
let bar: Actor;
let member: Actor;
let productId: string;

const newWarehouse = async (name: string) =>
  (
    await updateStock(keeper, {
      operation: "warehouse",
      id: null,
      name: `DEMO ${name} ${key}`,
    })
  )[0];

const stockOf = async (warehouseId: string) =>
  (
    await db.stockMovement.aggregate({
      where: { productId, warehouseId },
      _sum: { quantity: true },
    })
  )._sum.quantity ?? 0;

const fill = (warehouseId: string, quantity: number) =>
  updateStock(keeper, {
    operation: "movement",
    kind: "receipt",
    productId,
    warehouseId,
    quantity,
    reason: "",
  });

const open = async (actor: Actor, warehouseId: string, opening = 5000) =>
  (await updateTill(actor, {
    operation: "open",
    warehouseId,
    eventId: null,
    opening,
  }))!;

const sale = (
  sessionId: string,
  quantity: number,
  payment: "CASH" | "CARD" | "OTHER" = "CASH",
  idempotencyKey = randomUUID(),
) =>
  ({
    operation: "sell",
    sessionId,
    idempotencyKey,
    payment,
    given: null,
    lines: [{ id: productId, quantity }],
  }) satisfies TillInput;

beforeAll(async () => {
  const make = async (name: string, roles: RoleCode[]) => {
    const user = await db.user.create({
      data: {
        name: `DEMO ${name} ${key}`,
        email: `vk-${name}-${key}@example.test`,
        passwordHash: "unused",
        mustChangePassword: false,
        roles: { create: roles.map((roleId) => ({ roleId })) },
      },
    });
    return { id: user.id, roles };
  };
  [admin, keeper, cashier, bar, member] = await Promise.all([
    make("admin", ["CLUB_ADMIN"]),
    make("lager", ["WAREHOUSE_MANAGER"]),
    make("kasse", ["CASH_MANAGER"]),
    make("theke", ["HALL_CATERING"]),
    make("mitglied", ["MEMBER"]),
  ]);
  [productId] = await updateStock(keeper, {
    operation: "product",
    id: null,
    name: `DEMO Cola ${key}`,
    sku: null,
    category: "DEMO Getränke",
    unit: "Flasche",
    purchasePrice: 80,
    salePrice: 250,
    minimumStock: 0,
    supplierId: null,
    archived: false,
  });
});
afterAll(async () => {
  await db.$disconnect();
});

test("only the bar team and the treasurer open a till, one per place", async () => {
  const place = await newWarehouse("Theke A");
  await expect(open(member, place)).rejects.toThrow(/Berechtigung/);
  await expect(open(keeper, place)).rejects.toThrow(/Berechtigung/);
  const id = await open(bar, place);
  await expect(open(cashier, place)).rejects.toThrow(/schon eine Kasse/);
  const detail = (await tillDetail(bar, id))!;
  expect(detail.session.openingCents).toBe(5000);
  await expect(tillDetail(member, id)).rejects.toThrow(/Berechtigung/);
});

test("a sale books stock out once, even when sent twice", async () => {
  const place = await newWarehouse("Theke B");
  await fill(place, 10);
  const id = await open(bar, place);
  const input = sale(id, 3);
  await updateTill(bar, input);
  await updateTill(bar, input);
  await Promise.all([updateTill(bar, input), updateTill(bar, input)]);
  expect(await db.sale.count({ where: { cashSessionId: id } })).toBe(1);
  expect(await stockOf(place)).toBe(7);
  const stored = await db.sale.findUniqueOrThrow({
    where: { idempotencyKey: input.idempotencyKey },
    include: { items: true },
  });
  expect(stored).toMatchObject({ totalCents: 750, sellerId: bar.id });
  expect(stored.items[0]).toMatchObject({ quantity: 3, unitPriceCents: 250 });

  await expect(updateTill(bar, sale(id, 8))).rejects.toThrow(
    /Nicht genug Bestand/,
  );
  await expect(
    updateTill(bar, { ...sale(id, 1), given: 100 }),
  ).rejects.toThrow(/kleiner als die Summe/);
  expect(await stockOf(place)).toBe(7);
});

test("parallel sales cannot sell more than is in stock", async () => {
  const place = await newWarehouse("Theke C");
  await fill(place, 5);
  const id = await open(bar, place);
  const results = await Promise.allSettled(
    [1, 2, 3].map(() => updateTill(bar, sale(id, 2))),
  );
  expect(results.filter((r) => r.status === "fulfilled")).toHaveLength(2);
  expect(await stockOf(place)).toBe(1);
});

test("cancelling returns the goods; the stock page cannot reverse sales", async () => {
  const place = await newWarehouse("Theke D");
  await fill(place, 10);
  const id = await open(bar, place);
  const input = sale(id, 4);
  await updateTill(bar, input);
  const { id: saleId } = await db.sale.findUniqueOrThrow({
    where: { idempotencyKey: input.idempotencyKey },
  });
  const movement = await db.stockMovement.findFirstOrThrow({
    where: { reference: `VK-${saleId}` },
  });
  await expect(
    updateStock(keeper, { operation: "reverse", movementId: movement.id }),
  ).rejects.toThrow(/nicht storniert/);

  await expect(
    updateTill(member, { operation: "cancel", saleId, reason: "falsch" }),
  ).rejects.toThrow(/Berechtigung/);
  await updateTill(bar, { operation: "cancel", saleId, reason: "falsch" });
  expect(await stockOf(place)).toBe(10);
  await expect(
    updateTill(bar, { operation: "cancel", saleId, reason: "nochmal" }),
  ).rejects.toThrow(/bereits storniert/);
});

test("closing counts the cash, books revenue and difference, then locks", async () => {
  const place = await newWarehouse("Theke E");
  await fill(place, 20);
  const event = await db.event.create({
    data: {
      title: `DEMO Fest ${key}`,
      type: "Vereinsfest",
      location: "DEMO Halle",
      startsAt: new Date(Date.now() - 3_600_000),
      endsAt: new Date(Date.now() + 3_600_000),
    },
  });
  const id = (await updateTill(bar, {
    operation: "open",
    warehouseId: place,
    eventId: event.id,
    opening: 5000,
  }))!;
  await updateTill(bar, sale(id, 2, "CASH")); // 5,00 bar
  await updateTill(bar, sale(id, 4, "CARD")); // 10,00 Karte
  const cancelled = sale(id, 1, "CASH");
  await updateTill(bar, cancelled);
  const { id: cancelledId } = await db.sale.findUniqueOrThrow({
    where: { idempotencyKey: cancelled.idempotencyKey },
  });
  await updateTill(bar, {
    operation: "cancel",
    saleId: cancelledId,
    reason: "DEMO",
  });

  const detail = (await tillDetail(bar, id))!;
  expect(detail.session.expectedCents).toBe(5500);
  expect(detail.totals).toMatchObject({ total: 1500, cash: 500, card: 1000 });

  await updateTill(bar, {
    operation: "close",
    sessionId: id,
    counted: 5400,
    note: "DEMO",
  });
  const session = await db.cashSession.findUniqueOrThrow({ where: { id } });
  expect(session).toMatchObject({
    expectedCents: 5500,
    countedCents: 5400,
    closedById: bar.id,
  });
  const booked = await db.financeTransaction.findMany({
    where: { cashSessionId: id },
    orderBy: { amountCents: "desc" },
  });
  expect(booked.map((b) => [b.amountCents, b.costCenter, b.eventId])).toEqual([
    [1500, "Theke", event.id],
    [-100, "Theke", event.id],
  ]);

  await expect(updateTill(bar, sale(id, 1))).rejects.toThrow(/abgeschlossen/);
  await expect(
    updateTill(bar, { operation: "close", sessionId: id, counted: 0, note: "" }),
  ).rejects.toThrow(/abgeschlossen/);
  await expect(
    updateTill(cashier, { operation: "removeEntry", transactionId: booked[0].id }),
  ).rejects.toThrow(/Kassenabschluss/);

  // Danach darf am selben Ort wieder eine Kasse geöffnet werden.
  await open(bar, place);
});

test("treasurer books entries and sees the month", async () => {
  const entry = (actor: Actor, kind: "income" | "expense", amount: number) =>
    updateTill(actor, {
      operation: "entry",
      kind,
      amount,
      costCenter: `DEMO Stelle ${key}`,
      description: "DEMO Spende",
      day: "2031-03-10",
      eventId: null,
    });
  await expect(entry(bar, "income", 100)).rejects.toThrow(/Berechtigung/);
  const income = (await entry(cashier, "income", 20000))!;
  await entry(admin, "expense", 4500);
  const month = await financeOverview(cashier, "2031-03");
  const mine = () =>
    month.centers.find((c) => c.name === `DEMO Stelle ${key}`);
  expect(mine()).toEqual({
    name: `DEMO Stelle ${key}`,
    income: 20000,
    expenses: 4500,
  });
  expect(month.resultCents).toBe(month.income - month.expenses);
  await expect(financeOverview(bar, "2031-03")).rejects.toThrow(/Berechtigung/);
  await updateTill(cashier, { operation: "removeEntry", transactionId: income });
  const after = await financeOverview(cashier, "2031-03");
  expect(after.income).toBe(month.income - 20000);
  expect(
    await db.auditLog.count({
      where: { action: "FINANCE_REMOVEENTRY", entityId: income },
    }),
  ).toBe(1);
});
