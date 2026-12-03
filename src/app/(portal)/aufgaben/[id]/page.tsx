import { notFound } from "next/navigation";
import { requireReadyUser } from "@/lib/auth";
import { assignableUsers, taskDetail } from "@/lib/work";
import { TaskDetailView } from "@/components/task-detail-view";

export const metadata = { title: "Aufgabe" };

export default async function TaskPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const user = await requireReadyUser();
  const { id } = await params;
  const detail = await taskDetail(user, id);
  if (!detail) notFound();
  const users = detail.club ? await assignableUsers() : [];
  return <TaskDetailView detail={detail} users={users} />;
}
