import { requireReadyUser } from "@/lib/auth";
import { checklistOverview } from "@/lib/work";
import { ChecklistsView } from "@/components/checklists-view";

export const metadata = { title: "Checklisten" };

export default async function ChecklistsPage() {
  const user = await requireReadyUser();
  return <ChecklistsView data={await checklistOverview(user)} />;
}
