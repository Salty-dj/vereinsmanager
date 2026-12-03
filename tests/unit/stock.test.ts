import { expect, test } from "vitest";
import {
  parseEuro,
  StockError,
  stockErrorMessage,
  stockInput,
} from "../../src/lib/stock-input";

test("euro prices accept comma, dot and whole numbers", () => {
  expect(parseEuro("1,50")).toBe(150);
  expect(parseEuro("1.5")).toBe(150);
  expect(parseEuro("2")).toBe(200);
  expect(parseEuro(" 0,05 € ")).toBe(5);
  expect(parseEuro("1,234")).toBeNull();
  expect(parseEuro("-1")).toBeNull();
  expect(parseEuro("abc")).toBeNull();
});

test("product input converts prices and fills defaults", () => {
  const result = stockInput.parse({
    operation: "product",
    id: "",
    name: " Apfelschorle ",
    sku: "",
    category: "Getränke",
    unit: "Flasche",
    purchasePrice: "0,80",
    salePrice: "2",
    minimumStock: "24",
    supplierId: "",
  });
  expect(result).toMatchObject({
    name: "Apfelschorle",
    sku: null,
    id: null,
    supplierId: null,
    purchasePrice: 80,
    salePrice: 200,
    minimumStock: 24,
    archived: false,
  });
});

test("movement input rejects zero, negative and fractional quantities", () => {
  const base = {
    operation: "movement",
    kind: "receipt",
    productId: "p",
    warehouseId: "w",
    reason: "",
  };
  for (const quantity of ["0", "-3", "1,5", ""])
    expect(stockInput.safeParse({ ...base, quantity }).success).toBe(false);
  expect(stockInput.safeParse({ ...base, quantity: "12" }).success).toBe(true);
  expect(
    stockInput.safeParse({ ...base, kind: "steal", quantity: "1" }).success,
  ).toBe(false);
});

test("database errors become plain German messages", () => {
  expect(stockErrorMessage(new StockError("Eigene Meldung"))).toBe(
    "Eigene Meldung",
  );
  expect(
    stockErrorMessage(
      new Error("ERROR: Der Lagerbestand darf nicht negativ werden."),
    ),
  ).toMatch(/nicht genug Bestand/);
  expect(stockErrorMessage(new Error("boom"))).toMatch(/nicht gespeichert/);
});
