import type { PaymentType } from "@prisma/client";
import { z } from "zod";
import { parseEuro } from "./stock-input";

/** Fehler mit einer Meldung, die man direkt anzeigen kann. */
export class TillError extends Error {}

export function tillErrorMessage(error: unknown) {
  if (error instanceof TillError) return error.message;
  const text = error instanceof Error ? error.message : String(error);
  if (text.includes("nicht negativ"))
    return "Dafür ist an diesem Lagerort nicht genug Bestand vorhanden.";
  if (text.includes("CashSession_one_open_per_warehouse"))
    return "An diesem Lagerort ist schon eine Kasse offen.";
  return "Das konnte nicht gespeichert werden. Bitte Eingaben prüfen und erneut versuchen.";
}

export const paymentLabels: Record<PaymentType, string> = {
  CASH: "Bar",
  CARD: "Karte",
  OTHER: "Sonstiges",
};

/** Vorschläge für Kostenstellen; eigene sind ebenfalls erlaubt. */
export const costCenters = [
  "Theke",
  "Veranstaltung",
  "Einkauf",
  "Mitgliedsbeiträge",
  "Spenden",
  "Sonstiges",
] as const;

const id = z.string().trim().min(1).max(100);
const optionalId = id
  .or(z.literal(""))
  .optional()
  .transform((value) => value || null);
const text = (max: number, message: string) =>
  z.string().trim().min(1, message).max(max, `Höchstens ${max} Zeichen.`);
const day = z
  .string()
  .trim()
  .regex(/^\d{4}-\d{2}-\d{2}$/, "Bitte ein Datum wählen.");
/** Betrag in Euro. */
const euro = z.string().transform((value, ctx) => {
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
/** Leeres Feld: `empty`, sonst Betrag in Euro. */
const optionalEuro = <T extends number | null>(empty: T) =>
  z
    .string()
    .default("")
    .transform((value) => value.trim())
    .pipe(z.literal("").transform((): T => empty).or(euro));

export const tillInput = z.discriminatedUnion("operation", [
  z.object({
    operation: z.literal("open"),
    warehouseId: z.string().trim().min(1, "Bitte einen Lagerort wählen."),
    eventId: optionalId,
    opening: optionalEuro(0),
  }),
  z.object({
    operation: z.literal("sell"),
    sessionId: id,
    idempotencyKey: z.string().uuid(),
    payment: z.enum(["CASH", "CARD", "OTHER"], {
      message: "Bitte eine Zahlart wählen.",
    }),
    given: optionalEuro(null),
    lines: z
      .array(
        z.object({
          id,
          quantity: z.number().int().min(1).max(999),
        }),
      )
      .min(1, "Bitte zuerst Artikel antippen.")
      .max(60),
  }),
  z.object({
    operation: z.literal("cancel"),
    saleId: id,
    reason: text(200, "Bitte kurz angeben, warum storniert wird."),
  }),
  z.object({
    operation: z.literal("close"),
    sessionId: id,
    counted: euro,
    note: z.string().trim().max(1000, "Höchstens 1000 Zeichen.").default(""),
  }),
  z.object({
    operation: z.literal("entry"),
    kind: z.enum(["expense", "income"]),
    amount: euro.pipe(
      z.number().int().min(1, "Der Betrag muss größer als 0 sein."),
    ),
    costCenter: text(60, "Bitte eine Kostenstelle angeben."),
    description: text(200, "Bitte angeben, wofür."),
    day,
    eventId: optionalId,
  }),
  z.object({ operation: z.literal("removeEntry"), transactionId: id }),
]);
export type TillInput = z.infer<typeof tillInput>;

/** Formularfelder „line:<Artikel>“ werden zur Warenkorb-Liste. */
export function tillFormToInput(data: Iterable<[string, FormDataEntryValue]>) {
  const input: Record<string, unknown> = {};
  const lines: { id: string; quantity: number }[] = [];
  for (const [key, value] of data) {
    if (typeof value !== "string") continue;
    if (key.startsWith("line:")) {
      const quantity = Number(value);
      if (quantity > 0)
        lines.push({ id: key.slice(5), quantity: Math.trunc(quantity) });
    } else input[key] = value;
  }
  if (input.operation === "sell") input.lines = lines;
  return input;
}

/** „2026-12“ → erster Tag des Monats und des Folgemonats (deutsche Zeit). */
export function monthRange(month: string) {
  const match = /^(\d{4})-(\d{2})$/.exec(month);
  if (!match) return null;
  const year = Number(match[1]);
  const index = Number(match[2]);
  if (index < 1 || index > 12 || year < 2000 || year > 2100) return null;
  const next = index === 12 ? [year + 1, 1] : [year, index + 1];
  const pad = (n: number) => String(n).padStart(2, "0");
  return {
    from: `${year}-${pad(index)}-01T00:00`,
    to: `${next[0]}-${pad(next[1])}-01T00:00`,
    previous:
      index === 1 ? `${year - 1}-12` : `${year}-${pad(index - 1)}`,
    next: `${next[0]}-${pad(next[1])}`,
  };
}

/** Wechselgeld plus Barverkäufe: so viel Bargeld sollte in der Kasse sein. */
export function expectedCash(
  openingCents: number,
  sales: { payment: PaymentType; totalCents: number; status: string }[],
) {
  return (
    openingCents +
    sales
      .filter((s) => s.status === "COMPLETED" && s.payment === "CASH")
      .reduce((sum, s) => sum + s.totalCents, 0)
  );
}
