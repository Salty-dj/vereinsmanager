import type { TaskStatus } from "@prisma/client";
import { z } from "zod";

/** Fehler mit einer Meldung, die man direkt anzeigen kann. */
export class WorkError extends Error {}

export function workErrorMessage(error: unknown) {
  if (error instanceof WorkError) return error.message;
  return "Das konnte nicht gespeichert werden. Bitte Eingaben prüfen und erneut versuchen.";
}

export const taskStatusLabels: Record<TaskStatus, string> = {
  OPEN: "Offen",
  IN_PROGRESS: "In Arbeit",
  DONE: "Erledigt",
};

const id = z.string().trim().min(1).max(100);
// Fehlt das Feld ganz (z. B. Checkliste ohne Dienst gestartet), gilt es als leer.
const optionalId = id
  .or(z.literal(""))
  .optional()
  .transform((value) => value || null);
const checkbox = z.preprocess((value) => value === "on", z.boolean());
const text = (max: number, message: string) =>
  z.string().trim().min(1, message).max(max, `Höchstens ${max} Zeichen.`);
const optionalText = (max: number) =>
  z.string().trim().max(max, `Höchstens ${max} Zeichen.`).default("");
/** Datum aus <input type="date">, Ende des Tages in deutscher Zeit. */
const dueDate = z
  .string()
  .trim()
  .refine(
    (v) => v === "" || /^\d{4}-\d{2}-\d{2}$/.test(v),
    "Bitte ein Datum wählen.",
  )
  .transform((v) => (v ? v : null));

/**
 * Checklisten-Vorlage: ein Punkt pro Zeile, ein „*“ am Anfang macht ihn zur
 * Pflicht.
 */
export function parseChecklistLines(value: string) {
  return value
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean)
    .map((line) => {
      const required = line.startsWith("*");
      return {
        title: (required ? line.slice(1) : line).trim().slice(0, 200),
        required,
      };
    })
    .filter((item) => item.title);
}
export const checklistLinesText = (
  items: { title: string; required: boolean }[],
) => items.map((i) => (i.required ? "* " : "") + i.title).join("\n");

export const workInput = z.discriminatedUnion("operation", [
  z.object({
    operation: z.literal("task"),
    id: optionalId,
    title: text(160, "Bitte einen Titel eingeben."),
    description: optionalText(4000),
    assigneeId: optionalId,
    dueAt: dueDate,
    highPriority: checkbox,
    /** Nur beim Anlegen: zu welcher Veranstaltung die Aufgabe gehört. */
    eventId: optionalId,
  }),
  z.object({
    operation: z.literal("damage"),
    location: text(160, "Bitte angeben, wo der Schaden ist."),
    description: text(4000, "Bitte kurz beschreiben, was kaputt ist."),
    highPriority: checkbox,
  }),
  z.object({
    operation: z.literal("status"),
    taskId: id,
    status: z.enum(["OPEN", "IN_PROGRESS", "DONE"]),
  }),
  z.object({
    operation: z.literal("comment"),
    taskId: id,
    body: optionalText(2000),
  }),
  z.object({
    operation: z.literal("template"),
    id: optionalId,
    title: text(120, "Bitte einen Namen für die Checkliste eingeben."),
    items: z
      .string()
      .max(20000)
      .transform(parseChecklistLines)
      .refine(
        (items) => items.length > 0,
        "Bitte mindestens einen Punkt eintragen.",
      )
      .refine((items) => items.length <= 60, "Höchstens 60 Punkte."),
    archived: checkbox,
  }),
  z.object({
    operation: z.literal("dutyChecklist"),
    typeId: id,
    templateId: optionalId,
  }),
  z.object({
    operation: z.literal("start"),
    templateId: id,
    shiftId: optionalId,
  }),
  z.object({
    operation: z.literal("check"),
    executionId: id,
    finish: z
      .string()
      .optional()
      .transform((v) => v === "1"),
    results: z
      .array(
        z.object({
          id,
          done: z.boolean(),
          comment: z
            .string()
            .trim()
            .max(500, "Bemerkung: höchstens 500 Zeichen."),
        }),
      )
      .max(60),
  }),
  z.object({ operation: z.literal("discard"), executionId: id }),
  z.object({ operation: z.literal("itemPhotos"), itemId: id }),
  z.object({ operation: z.literal("removePhoto"), attachmentId: id }),
]);
export type WorkInput = z.infer<typeof workInput>;

/**
 * Formulardaten in ein Objekt wandeln. Checklisten-Punkte kommen als
 * „item:<id>“ (immer), „done:<id>“ (abgehakt) und „note:<id>“ (Bemerkung).
 * Dateien werden hier übersprungen, sie kommen getrennt an.
 */
export function workFormToInput(data: Iterable<[string, unknown]>) {
  const fields: Record<string, unknown> = {};
  const items: string[] = [];
  const done = new Set<string>();
  const notes = new Map<string, string>();
  for (const [key, value] of data) {
    if (typeof value !== "string") continue;
    if (key.startsWith("item:")) items.push(key.slice(5));
    else if (key.startsWith("done:")) done.add(key.slice(5));
    else if (key.startsWith("note:")) notes.set(key.slice(5), value);
    else fields[key] = value;
  }
  if (fields.operation === "check")
    fields.results = items.map((itemId) => ({
      id: itemId,
      done: done.has(itemId),
      comment: notes.get(itemId) ?? "",
    }));
  return fields;
}

/** „2026-12-24“ als Ende dieses Tages in deutscher Zeit. */
export function endOfGermanDay(day: string) {
  for (const offset of ["+01:00", "+02:00"]) {
    const date = new Date(`${day}T23:59:00${offset}`);
    const local = new Intl.DateTimeFormat("en-CA", {
      timeZone: "Europe/Berlin",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      hour12: false,
    }).format(date);
    if (local.startsWith(day) && local.endsWith("23")) return date;
  }
  return new Date(`${day}T22:59:00Z`);
}
