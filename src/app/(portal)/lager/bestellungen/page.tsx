import { redirect } from "next/navigation";
import { requireReadyUser } from "@/lib/auth";
import { can } from "@/lib/roles";
import { purchasingOverview } from "@/lib/stock";
import { PurchaseView } from "@/components/purchase-view";

export const metadata = { title: "Bestellungen · Lager & Einkauf" };

export default async function PurchasingPage() {
  const user = await requireReadyUser();
  if (!can(user.roles, "stock")) redirect("/");
  return <PurchaseView data={await purchasingOverview()} />;
}
