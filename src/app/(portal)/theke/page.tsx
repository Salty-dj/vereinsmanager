import { redirect } from "next/navigation";
import { requireReadyUser } from "@/lib/auth";
import { can } from "@/lib/roles";
import { tillOverview } from "@/lib/till";
import { TillOverviewView } from "@/components/till-view";

export const metadata = { title: "Theke" };

export default async function TillPage() {
  const user = await requireReadyUser();
  if (!can(user.roles, "till")) redirect("/");
  return <TillOverviewView data={await tillOverview(user)} />;
}
