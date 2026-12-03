import { redirect } from "next/navigation";
import { requireReadyUser } from "@/lib/auth";
import { can } from "@/lib/roles";
import { stockOverview } from "@/lib/stock";
import { StockView } from "@/components/stock-view";

export const metadata = { title: "Lager & Einkauf" };

export default async function StockPage() {
  const user = await requireReadyUser();
  if (!can(user.roles, "stock")) redirect("/");
  return <StockView data={await stockOverview()} />;
}
