import { requireReadyUser } from "@/lib/auth";
import { getDashboard } from "@/lib/dashboard";
import { DashboardView } from "@/components/dashboard-view";
export default async function Dashboard() {
  const user = await requireReadyUser();
  const data = await getDashboard(user);
  return <DashboardView firstName={user.name.split(" ")[0]} data={data} />;
}
