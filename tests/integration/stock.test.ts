import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, expect, test } from "vitest";
import { db } from "../../src/lib/db";
import { stockOverview, updateStock } from "../../src/lib/stock";

if (
  !new URL(
    process.env.DATABASE_URL ?? "postgresql://localhost/invalid",
  ).pathname.endsWith("_test")
)
  throw new Error("Die Lagertests benötigen eine getrennte Testdatenbank.");

const key = randomUUID().slice(0, 8);
let keeper: { id: string; roles: ("WAREHOUSE_MANAGER" | "MEMBER")[] };
let member: { id: string; roles: ("WAREHOUSE_MANAGER" | "MEMBER")[] };
let productId: string;
let hall: string;
let cellar: string;

const total = async (warehouseId: string) =>
  (
    await db.stockMovement.aggregate({
      where: { productId, warehouseId },
      _sum: { quantity: true },
    })
  )._sum.quantity ?? 0;

beforeAll(async () => {
  const [a, b] = await Promise.all(
    ["lager", "helfer"].map((name) =>
      db.user.create({
        data: {
          name: `DEMO ${name}`,
          email: `${name}-${key}@example.test`,
          passwordHash: "unused",
        },
      }),
    ),
  );
  keeper = { id: a.id, roles: ["WAREHOUSE_MANAGER"] };
  member = { id: b.id, roles: ["MEMBER"] };
  [hall] = await updateStock(keeper, {
    operation: "warehouse",
    id: null,
    name: `DEMO Halle ${key}`,
  });
  [cellar] = await updateStock(keeper, {
    operation: "warehouse",
    id: null,
    name: `DEMO Keller ${key}`,
  });
  [productId] = await updateStock(keeper, {
    operation: "product",
    id: null,
    name: `DEMO Wasser ${key}`,
    sku: null,
    category: "DEMO Getränke",
    unit: "Flasche",
    purchasePrice: 50,
    salePrice: 150,
    minimumStock: 10,
    supplierId: null,
    archived: false,
  });
});
afterAll(async () => {
  await db.$disconnect();
});

const book = (
  kind: "receipt" | "issue" | "plus" | "minus",
  quantity: number,
  warehouseId = hall,
) =>
  updateStock(keeper, {
    operation: "movement",
    kind,
    productId,
    warehouseId,
    quantity,
    reason: kind === "receipt" ? "" : "DEMO Test",
  });

test("members without the stock role cannot book", async () => {
  await expect(
    updateStock(member, {
      operation: "movement",
      kind: "receipt",
      productId,
      warehouseId: hall,
      quantity: 5,
      reason: "",
    }),
  ).rejects.toThrow(/Berechtigung/);
});

test("receipts, issues and corrections add up; stock never goes negative", async () => {
  await book("receipt", 24);
  await book("issue", 6);
  await book("minus", 2);
  await book("plus", 1);
  expect(await total(hall)).toBe(17);
  await expect(book("issue", 18)).rejects.toThrow(/negativ/);
  expect(await total(hall)).toBe(17);
  await expect(
    updateStock(keeper, {
      operation: "movement",
      kind: "minus",
      productId,
      warehouseId: hall,
      quantity: 1,
      reason: "",
    }),
  ).rejects.toThrow(/Grund/);
});

test("a transfer moves stock and its reversal moves it back exactly once", async () => {
  const ids = await updateStock(keeper, {
    operation: "transfer",
    productId,
    fromId: hall,
    toId: cellar,
    quantity: 7,
    reason: "",
  });
  expect(ids).toHaveLength(2);
  expect([await total(hall), await total(cellar)]).toEqual([10, 7]);
  await updateStock(keeper, { operation: "reverse", movementId: ids[1] });
  expect([await total(hall), await total(cellar)]).toEqual([17, 0]);
  await expect(
    updateStock(keeper, { operation: "reverse", movementId: ids[0] }),
  ).rejects.toThrow(/bereits storniert/);
});

test("concurrent reversals of one booking create only one counter-booking", async () => {
  const [id] = await book("receipt", 3, cellar);
  const results = await Promise.allSettled(
    [1, 2, 3].map(() =>
      updateStock(keeper, { operation: "reverse", movementId: id }),
    ),
  );
  expect(results.filter((r) => r.status === "fulfilled")).toHaveLength(1);
  expect(await total(cellar)).toBe(0);
});

test("overview shows per-location stock, warnings and the author", async () => {
  await book("issue", 10);
  const data = await stockOverview();
  const row = data.products.find((p) => p.id === productId)!;
  expect(row.total).toBe(7);
  expect(row.low).toBe(true);
  const latest = data.movements.find((m) => m.product === row.name)!;
  expect(latest.author).toBe("DEMO lager");
});
