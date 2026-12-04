"use server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { assertOrigin, requireReadyUser } from "@/lib/auth";
import { eventErrorMessage, updateEvent } from "@/lib/events";
import { eventFormToInput, eventInput } from "@/lib/event-input";
import { validationMessage, type ActionState } from "@/lib/validation";

const done: Record<string, string> = {
  event: "Veranstaltung gespeichert.",
  reserve: "Artikelplanung gespeichert.",
  unreserve: "Artikel aus der Planung entfernt.",
  finance: "Buchung gespeichert.",
  removeFinance: "Buchung entfernt.",
  followUp: "Notizen gespeichert.",
  close: "Nachbereitung abgeschlossen. Der Verbrauch ist im Lager gebucht.",
  reopen: "Die Veranstaltung ist wieder offen.",
};

/** Eine Aktion für alles rund um Veranstaltungen. */
export async function saveEvent(
  _previous: ActionState,
  data: FormData,
): Promise<ActionState> {
  const actor = await requireReadyUser();
  await assertOrigin();
  const input = eventInput.safeParse(eventFormToInput(data));
  if (!input.success) return { error: validationMessage(input.error) };
  let id: string;
  try {
    id = await updateEvent(actor, input.data);
  } catch (error) {
    return { error: eventErrorMessage(error) };
  }
  revalidatePath("/", "layout");
  const op = input.data.operation;
  if (op === "delete") redirect("/veranstaltungen");
  if (op === "event" && !input.data.id) redirect(`/veranstaltungen/${id}`);
  return { success: done[op] };
}
