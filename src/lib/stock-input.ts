import type { MovementType, OrderStatus } from "@prisma/client";
import { z } from "zod";

export class StockError extends Error {}

/** Übersetzt Datenbankfehler in verständliche Meldungen. */
export function stockErrorMessage(error: unknown) {
  if (error instanceof StockError) return error.message;
  const text = error instanceof Error ? error.message : String(error);
  if (text.includes("nicht negativ"))
    return "Dafür ist an diesem Lagerort nicht genug Bestand vorhanden.";
  if (
    text.includes("Unique constraint") ||
    (error as { code?: string })?.code === "P2002"
  )
    return "Dieser Name oder diese Artikelnummer wird bereits verwendet.";
  return "Die Buchung konnte nicht gespeichert werden. Bitte Eingaben prüfen und erneut versuchen.";
}

const id = z.string().trim().min(1).max(100);
const optionalId = id.or(z.literal("")).transform((value) => value || null);
const name = z
  .string()
  .trim()
  .min(1, "Bitte einen Namen eingeben.")
  .max(120, "Höchstens 120 Zeichen.");
const optionalText = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .transform((value) => value || null);
const checkbox = z.preprocess((value) => value === "on", z.boolean());
const count = (min: number, message: string) =>
  z
    .string()
    .trim()
    .regex(/^\d{1,6}$/, message)
    .transform(Number)
    .pipe(z.number().int().min(min, message).max(100000, message));

/** Wandelt „1,50“, „1.5“ oder „2“ in Cent um. */
export function parseEuro(value: string) {
  const text = value.trim().replace(/\s|€/g, "");
  const match = /^(\d{1,6})(?:[.,](\d{1,2}))?$/.exec(text);
  if (!match) return null;
  return Number(match[1]) * 100 + Number((match[2] ?? "0").padEnd(2, "0"));
}
const euro = z.string().transform((value, ctx) => {
  const cents = parseEuro(value);
  if (cents === null) {
    ctx.addIssue({
      code: "custom",
      message: "Bitte einen Preis wie 1,50 eingeben.",
    });
    return z.NEVER;
  }
  return cents;
});

/** Mengen in Tabellenformularen: leere Felder und 0 bedeuten „nichts“. */
const positiveLines = (message: string) =>
  z
    .array(
      z.object({
        id,
        quantity: count(0, "Menge: bitte ganze Zahlen ab 0 eintragen."),
      }),
    )
    .max(1000)
    .transform((lines) => lines.filter((line) => line.quantity > 0))
    .refine((lines) => lines.length > 0, message);

/**
 * Formulardaten in ein Objekt wandeln. Felder „line:<id>“ werden zur Liste
 * `lines` (bestellte, gelieferte oder gezählte Mengen); leere Felder fallen weg.
 */
export function formToInput(data: Iterable<[string, unknown]>) {
  const fields: Record<string, unknown> = {};
  const lines: { id: string; quantity: string }[] = [];
  for (const [key, value] of data) {
    if (typeof value !== "string") continue;
    if (key.startsWith("line:")) {
      if (value.trim()) lines.push({ id: key.slice(5), quantity: value });
    } else fields[key] = value;
  }
  return { ...fields, lines };
}

export const orderStatusLabels: Record<OrderStatus, string> = {
  DRAFT: "Entwurf",
  ORDERED: "Bestellt",
  PARTIAL: "Teilweise geliefert",
  RECEIVED: "Abgeschlossen",
  CANCELLED: "Storniert",
};

export const movementKinds = {
  receipt: "Zugang (Ware kommt rein)",
  issue: "Entnahme (Ware geht raus)",
  plus: "Korrektur: mehr als gedacht",
  minus: "Korrektur: weniger als gedacht",
} as const;
export type MovementKind = keyof typeof movementKinds;

export const stockInput = z.discriminatedUnion("operation", [
  z.object({
    operation: z.literal("product"),
    id: optionalId,
    name,
    sku: optionalText(40),
    category: name,
    unit: z.string().trim().min(1, "Bitte eine Einheit eingeben.").max(30),
    purchasePrice: euro,
    salePrice: euro,
    minimumStock: count(0, "Mindestbestand: bitte eine ganze Zahl ab 0."),
    supplierId: optionalId,
    archived: checkbox,
  }),
  z.object({ operation: z.literal("warehouse"), id: optionalId, name }),
  z.object({
    operation: z.literal("supplier"),
    id: optionalId,
    name,
    email: z
      .string()
      .trim()
      .max(254)
      .email("Bitte eine gültige E-Mail-Adresse eingeben.")
      .or(z.literal(""))
      .transform((value) => value || null),
    phone: optionalText(50),
    address: optionalText(200),
  }),
  z.object({
    operation: z.literal("movement"),
    kind: z.enum(["receipt", "issue", "plus", "minus"]),
    productId: id,
    warehouseId: id,
    quantity: count(1, "Menge: bitte eine ganze Zahl ab 1."),
    reason: z.string().trim().max(200),
  }),
  z.object({
    operation: z.literal("transfer"),
    productId: id,
    fromId: id,
    toId: id,
    quantity: count(1, "Menge: bitte eine ganze Zahl ab 1."),
    reason: z.string().trim().max(200),
  }),
  z.object({ operation: z.literal("reverse"), movementId: id }),
  z.object({
    operation: z.literal("order"),
    supplierId: id,
    lines: positiveLines(
      "Bitte bei mindestens einem Artikel eine Menge eintragen.",
    ),
  }),
  z.object({
    operation: z.literal("receive"),
    orderId: id,
    warehouseId: id,
    lines: positiveLines(
      "Bitte bei mindestens einer Position die gelieferte Menge eintragen.",
    ),
  }),
  z.object({ operation: z.literal("closeOrder"), orderId: id }),
  z.object({
    operation: z.literal("inventory"),
    warehouseId: id,
    lines: z
      .array(
        z.object({
          id,
          quantity: count(0, "Gezählt: bitte ganze Zahlen ab 0 eintragen."),
        }),
      )
      .min(1, "Bitte mindestens einen Artikel zählen.")
      .max(1000),
  }),
]);
export type StockInput = z.infer<typeof stockInput>;

export const movementLabels: Record<MovementType, string> = {
  RECEIPT: "Zugang",
  ISSUE: "Entnahme",
  TRANSFER: "Umbuchung",
  INVENTORY: "Korrektur",
  SALE: "Verkauf",
  REVERSAL: "Storno",
};
