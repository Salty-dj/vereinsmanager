import { redirect } from "next/navigation";
import { requireReadyUser } from "@/lib/auth";
import { can } from "@/lib/roles";
import { inventoryOverview } from "@/lib/stock";
import { InventoryView } from "@/components/inventory-view";

export const metadata = { title: "Inventur · Lager & Einkauf" };

export default async function InventoryPage({
  searchParams,
}: {
  searchParams: Promise<{ ort?: string | string[] }>;
}) {
  const user = await requireReadyUser();
  if (!can(user.roles, "stock")) redirect("/");
  const { ort } = await searchParams;
  return (
    <InventoryView
      data={await inventoryOverview(typeof ort === "string" ? ort : undefined)}
    />
  );
}
