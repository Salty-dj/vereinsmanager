import { expect, test } from "vitest";
import {
  eventFormToInput,
  eventInput,
  inputDateTime,
  shortage,
} from "../../src/lib/event-input";

test("event form: budget in euro, empty budget is 0, unknown type rejected", () => {
  const base = {
    operation: "event",
    title: "Heimspieltag",
    type: "Spieltag",
    location: "Sporthalle",
    startsAt: "2026-12-14T10:00",
    endsAt: "2026-12-14T18:00",
    description: "",
    managerId: "",
  };
  expect(eventInput.parse({ ...base, budget: "250,50" })).toMatchObject({
    budget: 25050,
    managerId: null,
    id: null,
  });
  expect(eventInput.parse({ ...base, budget: "" })).toMatchObject({
    budget: 0,
  });
  expect(eventInput.safeParse({ ...base, budget: "viel" }).success).toBe(false);
  expect(
    eventInput.safeParse({ ...base, budget: "", type: "Party" }).success,
  ).toBe(false);
});

test("finance needs a positive amount", () => {
  const entry = {
    operation: "finance",
    eventId: "e1",
    kind: "expense",
    description: "Brötchen",
    day: "2026-12-14",
  };
  expect(eventInput.parse({ ...entry, amount: "12,90" })).toMatchObject({
    amount: 1290,
  });
  expect(eventInput.safeParse({ ...entry, amount: "0" }).success).toBe(false);
});

test("closing collects used amounts; empty fields count as 0", () => {
  const input = eventInput.parse(
    eventFormToInput([
      ["operation", "close"],
      ["eventId", "e1"],
      ["followUp", " Gut gelaufen "],
      ["used:r1", "5"],
      ["used:r2", ""],
    ]),
  );
  expect(input).toEqual({
    operation: "close",
    eventId: "e1",
    followUp: "Gut gelaufen",
    used: [
      { id: "r1", quantity: 5 },
      { id: "r2", quantity: 0 },
    ],
  });
});

test("shortage counts what other events already reserved", () => {
  expect(shortage(10, 30, 0)).toBe(0);
  expect(shortage(10, 30, 25)).toBe(5);
  expect(shortage(10, 4, 0)).toBe(6);
  expect(shortage(10, -2, 0)).toBe(10);
  expect(shortage(10, 5, 20)).toBe(10);
});

test("date and time for the form are shown in German time", () => {
  expect(inputDateTime(new Date("2026-12-14T09:30:00Z"))).toBe(
    "2026-12-14T10:30",
  );
  expect(inputDateTime(new Date("2026-07-01T16:00:00Z"))).toBe(
    "2026-07-01T18:00",
  );
});
