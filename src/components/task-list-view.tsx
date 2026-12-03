import Link from "next/link";
import type { taskList } from "@/lib/work";
import { taskStatusLabels } from "@/lib/work-input";
import { PageTabs } from "@/components/page-tabs";
import { DamageForm, DueBadge, TaskForm } from "@/components/task-parts";

type Tasks = Awaited<ReturnType<typeof taskList>>["tasks"];

export function TaskListView({
  userId,
  view: key,
  club,
  tasks,
  users,
}: {
  userId: string;
  view: string;
  club: boolean;
  tasks: Tasks;
  users: { id: string; name: string }[];
}) {
  const user = { id: userId };
  const tabs = [
    { href: "/aufgaben", label: "Meine" },
    ...(club
      ? [{ href: "/aufgaben?ansicht=alle", label: "Alle offenen" }]
      : []),
    { href: "/aufgaben?ansicht=erledigt", label: "Erledigt" },
  ];
  const current = key ? `/aufgaben?ansicht=${key}` : "/aufgaben";

  return (
    <div className="stack duty-module">
      <header className="page-intro">
        <div>
          <h1>Aufgaben</h1>
          <p>
            Was im Verein zu tun ist, wer sich kümmert und bis wann. Kaputtes
            meldest du hier als Schaden.
          </p>
        </div>
      </header>

      <div className="stock-actions">
        <section className="panel padded stack" id="schaden">
          <h2>Schaden melden</h2>
          <details>
            <summary>Etwas ist kaputt oder fehlt</summary>
            <DamageForm />
          </details>
        </section>
        {club && (
          <section className="panel padded stack" id="neu">
            <h2>Neue Aufgabe</h2>
            <details>
              <summary>Aufgabe anlegen und zuweisen</summary>
              <TaskForm users={users} />
            </details>
          </section>
        )}
      </div>

      <PageTabs label="Aufgaben-Ansicht" tabs={tabs} current={current} />

      {tasks.length === 0 ? (
        <section className="panel padded empty-state">
          <h3>
            {key === "erledigt"
              ? "Noch nichts erledigt"
              : "Gerade nichts zu tun"}
          </h3>
          <p>
            {key === ""
              ? "Hier stehen Aufgaben, die dir zugewiesen sind oder die du gemeldet hast."
              : "Sobald es etwas gibt, steht es hier."}
          </p>
        </section>
      ) : (
        <ul className="task-list">
          {tasks.map((task) => {
            const mine = task.assigneeId === user.id;
            return (
              <li
                key={task.id}
                className={
                  task.highPriority && task.status !== "DONE"
                    ? "is-urgent"
                    : undefined
                }
              >
                <Link href={`/aufgaben/${task.id}`} className="task-link">
                  <strong>{task.title}</strong>
                  <span className="task-meta">
                    <span
                      className={
                        "badge" +
                        (task.status === "DONE"
                          ? " is-done"
                          : task.status === "IN_PROGRESS"
                            ? " is-open"
                            : "")
                      }
                    >
                      {taskStatusLabels[task.status]}
                    </span>
                    {task.highPriority && task.status !== "DONE" && (
                      <span className="badge is-alert">Dringend</span>
                    )}
                    <DueBadge dueAt={task.dueAt} overdue={task.overdue} />
                    {task._count.damageReports > 0 && (
                      <span className="badge">Schaden</span>
                    )}
                  </span>
                  <small className="muted">
                    {task.assignee
                      ? mine
                        ? "Du kümmerst dich"
                        : `${task.assignee.name} kümmert sich`
                      : "Noch niemand zugewiesen"}
                    {task.createdBy && ` · gemeldet von ${task.createdBy.name}`}
                    {task._count.comments > 0 &&
                      ` · ${task._count.comments} ${task._count.comments === 1 ? "Kommentar" : "Kommentare"}`}
                  </small>
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
