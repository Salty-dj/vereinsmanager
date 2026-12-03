import { requireReadyUser } from "@/lib/auth";
import { assignableUsers, taskList, type TaskFilter } from "@/lib/work";
import { TaskListView } from "@/components/task-list-view";

export const metadata = { title: "Aufgaben" };

const views: Record<string, TaskFilter> = {
  "": "mine",
  alle: "open",
  erledigt: "done",
};

export default async function TasksPage({
  searchParams,
}: {
  searchParams: Promise<{ ansicht?: string | string[] }>;
}) {
  const user = await requireReadyUser();
  const { ansicht } = await searchParams;
  const key = typeof ansicht === "string" && ansicht in views ? ansicht : "";
  const { club, tasks } = await taskList(user, views[key]);
  const users = club ? await assignableUsers() : [];
  return (
    <TaskListView
      userId={user.id}
      view={key}
      club={club}
      tasks={tasks}
      users={users}
    />
  );
}
