import { expect, test } from "vitest";
import {
  expectedCash,
  monthRange,
  tillFormToInput,
  tillInput,
} from "../../src/lib/till-input";

test("a sale collects the cart lines; empty cash given means none", () => {
  const input = tillInput.parse(
    tillFormToInput([
      ["operation", "sell"],
      ["sessionId", "s1"],
      ["idempotencyKey", "7d3f2c1e-1111-4a2b-9c3d-123456789abc"],
      ["payment", "CASH"],
      ["given", ""],
      ["line:p1", "2"],
      ["line:p2", "0"],
    ]),
  );
  expect(input).toMatchObject({
    operation: "sell",
    given: null,
    lines: [{ id: "p1", quantity: 2 }],
  });
  expect(
    tillInput.safeParse(
      tillFormToInput([
        ["operation", "sell"],
        ["sessionId", "s1"],
        ["idempotencyKey", "7d3f2c1e-1111-4a2b-9c3d-123456789abc"],
        ["payment", "CARD"],
      ]),
    ).success,
  ).toBe(false);
});

test("opening cash may be empty, counted cash may not", () => {
  expect(
    tillInput.parse({ operation: "open", warehouseId: "w", opening: "" }),
  ).toMatchObject({ opening: 0, eventId: null });
  expect(
    tillInput.parse({ operation: "open", warehouseId: "w", opening: "50,5" }),
  ).toMatchObject({ opening: 5050 });
  expect(
    tillInput.safeParse({ operation: "close", sessionId: "s", counted: "" })
      .success,
  ).toBe(false);
  expect(
    tillInput.safeParse({
      operation: "entry",
      kind: "expense",
      amount: "0",
      costCenter: "Einkauf",
      description: "x",
      day: "2026-12-05",
    }).success,
  ).toBe(false);
});

test("expected cash counts only completed cash sales", () => {
  expect(
    expectedCash(10000, [
      { payment: "CASH", totalCents: 500, status: "COMPLETED" },
      { payment: "CARD", totalCents: 700, status: "COMPLETED" },
      { payment: "CASH", totalCents: 900, status: "CANCELLED" },
    ]),
  ).toBe(10500);
});

test("month range wraps the year", () => {
  expect(monthRange("2026-12")).toMatchObject({
    from: "2026-12-01T00:00",
    to: "2027-01-01T00:00",
    previous: "2026-11",
    next: "2027-01",
  });
  expect(monthRange("2027-01")?.previous).toBe("2026-12");
  expect(monthRange("2026-13")).toBeNull();
  expect(monthRange("abc")).toBeNull();
});
