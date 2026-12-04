"use server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { assertOrigin, requireReadyUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { tillErrorMessage, updateTill } from "@/lib/till";
import { tillFormToInput, tillInput } from "@/lib/till-input";
import { validationMessage, type ActionState } from "@/lib/validation";

export type TillState = ActionState & {
  /** Schlüssel des zuletzt gebuchten Verkaufs: leert den Warenkorb. */
  done?: string;
};

const money = (cents: number) =>
  (cents / 100).toLocaleString("de-DE", { style: "currency", currency: "EUR" });

const messages: Record<string, string> = {
  cancel: "Verkauf storniert. Die Ware ist wieder im Lager.",
  close: "Kasse abgeschlossen. Der Umsatz ist in den Finanzen gebucht.",
  entry: "Buchung gespeichert.",
  removeEntry: "Buchung gelöscht.",
};

/** Eine Aktion für Theke und Finanzen. */
export async function saveTill(
  _previous: TillState,
  data: FormData,
): Promise<TillState> {
  const actor = await requireReadyUser();
  await assertOrigin();
  const input = tillInput.safeParse(tillFormToInput(data));
  if (!input.success) return { error: validationMessage(input.error) };
  let id: string | null;
  try {
    id = await updateTill(actor, input.data);
  } catch (error) {
    return { error: tillErrorMessage(error) };
  }
  revalidatePath("/", "layout");
  const op = input.data.operation;
  if (op === "open" && id) redirect(`/theke/${id}`);
  if (op === "sell") {
    const sale = await db.sale.findUnique({
      where: { idempotencyKey: input.data.idempotencyKey },
      select: { totalCents: true, givenCents: true },
    });
    const change =
      sale?.givenCents != null ? sale.givenCents - sale.totalCents : null;
    return {
      done: input.data.idempotencyKey,
      success:
        `Verkauft: ${money(sale?.totalCents ?? 0)}.` +
        (change ? ` Rückgeld: ${money(change)}.` : ""),
    };
  }
  return { success: messages[op] };
}
