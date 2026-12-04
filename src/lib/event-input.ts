import { z } from "zod";
import { parseEuro } from "./stock-input";

/** Fehler mit einer Meldung, die man direkt anzeigen kann. */
export class EventError extends Error {}

export function eventErrorMessage(error: unknown) {
  if (error instanceof EventError) return error.message;
  const text = error instanceof Error ? error.message : String(error);
  if (text.includes("nicht negativ"))
    return "Dafür ist an diesem Lagerort nicht genug Bestand vorhanden.";
  return "Das konnte nicht gespeichert werden. Bitte Eingaben prüfen und erneut versuchen.";
}

export const eventTypes = [
  "Spieltag",
  "Turnier",
  "Vereinsfest",
  "Versammlung",
  "Sonstiges",
] as const;

const id = z.string().trim().min(1).max(100);
const optionalId = id
  .or(z.literal(""))
  .optional()
  .transform((value) => value || null);
const text = (max: number, message: string) =>
  z.string().trim().min(1, message).max(max, `Höchstens ${max} Zeichen.`);
const optionalText = (max: number) =>
  z.string().trim().max(max, `Höchstens ${max} Zeichen.`).default("");
const localTime = (message: string) =>
  z.string().regex(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/, message);
const day = z
  .string()
  .trim()
  .regex(/^\d{4}-\d{2}-\d{2}$/, "Bitte ein Datum wählen.");
const count = z
  .string()
  .trim()
  .regex(/^\d{1,6}$/, "Menge: bitte eine ganze Zahl ab 0 eintragen.")
  .transform(Number);
/** Betrag in Euro; leer zählt als 0, wenn `optional`. */
const euro = (optional: boolean) =>
  z.string().transform((value, ctx) => {
    if (optional && !value.trim()) return 0;
    const cents = parseEuro(value);
    if (cents === null) {
      ctx.addIssue({
        code: "custom",
        message: "Bitte einen Betrag wie 150 oder 12,50 eingeben.",
      });
      return z.NEVER;
    }
    return cents;
  });

export const eventInput = z.discriminatedUnion("operation", [
  z.object({
    operation: z.literal("event"),
    id: optionalId,
    title: text(120, "Bitte einen Namen eingeben."),
    type: z.enum(eventTypes, { message: "Bitte eine Art wählen." }),
    location: text(120, "Bitte einen Ort eingeben."),
    startsAt: localTime("Bitte Beginn angeben."),
    endsAt: localTime("Bitte Ende angeben."),
    description: optionalText(4000),
    budget: euro(true),
    managerId: optionalId,
  }),
  z.object({ operation: z.literal("delete"), eventId: id }),
  z.object({
    operation: z.literal("reserve"),
    eventId: id,
    productId: id,
    warehouseId: id,
    quantity: count,
  }),
  z.object({ operation: z.literal("unreserve"), reservationId: id }),
  z.object({
    operation: z.literal("finance"),
    eventId: id,
    kind: z.enum(["expense", "income"]),
    amount: euro(false).refine((c) => c > 0, "Der Betrag muss über 0 liegen."),
    description: text(200, "Bitte kurz beschreiben, wofür."),
    day,
  }),
  z.object({ operation: z.literal("removeFinance"), transactionId: id }),
  z.object({
    operation: z.literal("followUp"),
    eventId: id,
    followUp: optionalText(4000),
  }),
  z.object({
    operation: z.literal("close"),
    eventId: id,
    followUp: optionalText(4000),
    used: z
      .array(z.object({ id, quantity: count }))
      .max(500)
      .default([]),
  }),
  z.object({ operation: z.literal("reopen"), eventId: id }),
]);
export type EventInput = z.infer<typeof eventInput>;

/**
 * Formulardaten in ein Objekt wandeln. Verbrauchte Mengen kommen als
 * „used:<Reservierung>“; leere Felder zählen als 0.
 */
export function eventFormToInput(data: Iterable<[string, unknown]>) {
  const fields: Record<string, unknown> = {};
  const used: { id: string; quantity: string }[] = [];
  for (const [key, value] of data) {
    if (typeof value !== "string") continue;
    if (key.startsWith("used:"))
      used.push({ id: key.slice(5), quantity: value.trim() || "0" });
    else fields[key] = value;
  }
  if (fields.operation === "close") fields.used = used;
  return fields;
}

/** Datum und Uhrzeit für <input type="datetime-local"> in deutscher Zeit. */
export function inputDateTime(date: Date | null | undefined) {
  if (!date) return "";
  return new Intl.DateTimeFormat("sv-SE", {
    timeZone: "Europe/Berlin",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  })
    .format(date)
    .replace(" ", "T");
}

/**
 * Wie viel für eine Veranstaltung fehlt: reserviert minus das, was am Lagerort
 * nach Abzug der Reservierungen anderer offener Veranstaltungen frei ist.
 */
export function shortage(reserved: number, stock: number, reservedByOthers: number) {
  const free = Math.max(0, stock - reservedByOthers);
  return Math.max(0, reserved - free);
}
