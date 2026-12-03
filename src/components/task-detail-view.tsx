import Link from "next/link";
import type { taskDetail } from "@/lib/work";
import { taskStatusLabels } from "@/lib/work-input";
import { PhotoInput } from "@/components/photo-input";
import { DueBadge, stampFormat, TaskForm } from "@/components/task-parts";
import { WorkForm } from "@/components/work-form";

export function TaskDetailView({
  detail,
  users,
}: {
  detail: NonNullable<Awaited<ReturnType<typeof taskDetail>>>;
  users: { id: string; name: string }[];
}) {
  const { task, photos, club, canChangeStatus } = detail;
  const damage = task.damageReports[0];

  return (
    <div className="stack duty-module task-detail">
      <Link className="return-link" href="/aufgaben">
        ← Alle Aufgaben
      </Link>
      <header className="page-intro">
        <div>
          <h1>{task.title}</h1>
          <p className="task-meta">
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
            <DueBadge dueAt={task.dueAt} overdue={detail.overdue} />
          </p>
        </div>
      </header>

      <div className="task-columns">
        <section className="panel padded stack">
          <h2>{damage ? "Schadensmeldung" : "Worum geht es?"}</h2>
          {damage && (
            <p>
              <strong>Ort:</strong> {damage.location}
            </p>
          )}
          {task.description ? (
            <p className="task-text">{task.description}</p>
          ) : (
            <p className="muted">Keine Beschreibung.</p>
          )}
          <p className="muted">
            {task.createdBy
              ? `Angelegt von ${task.createdBy.name}`
              : "Angelegt"}{" "}
            am {stampFormat.format(task.createdAt)} ·{" "}
            {task.assignee
              ? `${task.assignee.name} kümmert sich`
              : "Noch niemand zugewiesen"}
          </p>
          {photos.length > 0 && (
            <div className="photo-grid">
              {photos.map((photo) => (
                <a
                  key={photo.id}
                  href={`/api/anhaenge/${photo.id}`}
                  target="_blank"
                  rel="noopener"
                >
                  {/* eslint-disable-next-line @next/next/no-img-element -- geschützte Fotos, kein öffentlicher Bildpfad */}
                  <img
                    src={`/api/anhaenge/${photo.id}`}
                    alt={`Foto ${photo.name}${photo.owner ? ` von ${photo.owner.name}` : ""}`}
                    loading="lazy"
                  />
                </a>
              ))}
            </div>
          )}
        </section>

        <section className="panel padded stack">
          <h2>Stand</h2>
          {canChangeStatus ? (
            <div className="status-buttons">
              {(["OPEN", "IN_PROGRESS", "DONE"] as const).map((status) => (
                <WorkForm
                  key={status}
                  operation="status"
                  label={
                    status === "DONE" ? "Erledigt ✓" : taskStatusLabels[status]
                  }
                  variant={status === task.status ? "default" : "outline"}
                  compact
                >
                  <input type="hidden" name="taskId" value={task.id} />
                  <input type="hidden" name="status" value={status} />
                </WorkForm>
              ))}
            </div>
          ) : (
            <p className="muted">
              Den Stand ändert, wer sich kümmert, oder die Vereinsverwaltung.
            </p>
          )}
          {club && (
            <details>
              <summary>Aufgabe bearbeiten oder zuweisen</summary>
              <TaskForm users={users} task={task} />
            </details>
          )}
        </section>
      </div>

      <section className="sheet">
        <h2 className="sheet-head">Kommentare</h2>
        <div className="padded stack">
          {task.comments.length === 0 && (
            <p className="muted">Noch keine Kommentare.</p>
          )}
          {task.comments.length > 0 && (
            <ol className="comment-list">
              {task.comments.map((c) => (
                <li key={c.id}>
                  <small className="muted">
                    {c.author?.name ?? "Ehemaliges Konto"} ·{" "}
                    {stampFormat.format(c.createdAt)}
                  </small>
                  <p className="task-text">{c.body}</p>
                </li>
              ))}
            </ol>
          )}
          <WorkForm operation="comment" label="Kommentar speichern">
            <input type="hidden" name="taskId" value={task.id} />
            <label>
              Kommentar
              <textarea
                name="body"
                maxLength={2000}
                rows={3}
                placeholder="z. B. Ersatzteil ist bestellt."
              />
            </label>
            <PhotoInput label="Fotos hinzufügen (freiwillig)" />
          </WorkForm>
        </div>
      </section>
    </div>
  );
}
