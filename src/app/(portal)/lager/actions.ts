"use server";
import { revalidatePath } from "next/cache";
import { assertOrigin, requirePermission } from "@/lib/auth";
import { stockErrorMessage, updateStock } from "@/lib/stock";
import { formToInput, stockInput } from "@/lib/stock-input";
import { validationMessage, type ActionState } from "@/lib/validation";

const done: Record<string, string> = {
  product: "Artikel gespeichert.",
  warehouse: "Lagerort gespeichert.",
  supplier: "Lieferant gespeichert.",
  movement: "Gebucht.",
  transfer: "Umgebucht.",
  reverse: "Buchung storniert.",
  order: "Bestellung angelegt. Sie steht jetzt unter „Offene Bestellungen“.",
  receive: "Wareneingang gebucht.",
  closeOrder: "Bestellung abgeschlossen.",
  inventory: "Inventur abgeschlossen. Abweichungen sind als Korrektur gebucht.",
};

export async function saveStock(
  _previous: ActionState,
  data: FormData,
): Promise<ActionState> {
  const actor = await requirePermission("stock");
  await assertOrigin();
  const input = stockInput.safeParse(formToInput(data));
  if (!input.success) return { error: validationMessage(input.error) };
  try {
    await updateStock(actor, input.data);
  } catch (error) {
    return { error: stockErrorMessage(error) };
  }
  revalidatePath("/");
  revalidatePath("/lager", "layout");
  return { success: done[input.data.operation] };
}
