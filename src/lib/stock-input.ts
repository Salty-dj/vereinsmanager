import type { MovementType } from "@prisma/client";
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
