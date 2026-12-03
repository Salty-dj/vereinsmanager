"use server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { assertOrigin, requireReadyUser } from "@/lib/auth";
import { photoFiles, preparePhotos } from "@/lib/photos";
import { updateWork, workErrorMessage } from "@/lib/work";
import { workFormToInput, workInput } from "@/lib/work-input";
import { validationMessage, type ActionState } from "@/lib/validation";

const done: Record<string, string> = {
  task: "Aufgabe gespeichert.",
  damage:
    "Danke! Der Schaden ist gemeldet. Die Vereinsverwaltung kümmert sich.",
  status: "Stand gespeichert.",
  comment: "Kommentar gespeichert.",
  template: "Checkliste gespeichert.",
  dutyChecklist: "Zuordnung gespeichert.",
  check: "Zwischengespeichert.",
  discard: "Checkliste verworfen.",
};

/** Eine Aktion für Aufgaben, Schadensmeldungen und Checklisten. */
export async function saveWork(
  _previous: ActionState,
  data: FormData,
): Promise<ActionState> {
  const actor = await requireReadyUser();
  await assertOrigin();
  const input = workInput.safeParse(workFormToInput(data));
  if (!input.success) return { error: validationMessage(input.error) };
  let id: string;
  try {
    const canUpload =
      input.data.operation === "damage" || input.data.operation === "comment";
    const photos = canUpload ? await preparePhotos(photoFiles(data)) : [];
    id = await updateWork(actor, input.data, photos);
  } catch (error) {
    return { error: workErrorMessage(error) };
  }
  revalidatePath("/", "layout");
  const op = input.data.operation;
  if (op === "start") redirect(`/checklisten/${id}`);
  if (op === "check" && input.data.finish) redirect(`/checklisten/${id}`);
  if (op === "discard") redirect("/checklisten");
  if (op === "task" && !input.data.id) redirect(`/aufgaben/${id}`);
  return { success: done[op] };
}
