import { redirect } from "next/navigation";
import { requireReadyUser } from "@/lib/auth";
import { can } from "@/lib/roles";
import { financeOverview } from "@/lib/till";
import { monthRange } from "@/lib/till-input";
import { FinanceView } from "@/components/finance-view";

export const metadata = { title: "Finanzen" };

const thisMonth = () =>
  new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Berlin" })
    .format(new Date())
    .slice(0, 7);

export default async function FinancePage({
  searchParams,
}: {
  searchParams: Promise<{ monat?: string | string[] }>;
}) {
  const user = await requireReadyUser();
  if (!can(user.roles, "finance")) redirect("/");
  const { monat } = await searchParams;
  const month =
    typeof monat === "string" && monthRange(monat) ? monat : thisMonth();
  return (
    <FinanceView data={await financeOverview(user, month)} current={thisMonth()} />
  );
}
