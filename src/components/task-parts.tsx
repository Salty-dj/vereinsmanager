import { PhotoInput } from "@/components/photo-input";
import { WorkForm } from "@/components/work-form";

export const dayFormat = new Intl.DateTimeFormat("de-DE", {
  timeZone: "Europe/Berlin",
  weekday: "short",
  day: "2-digit",
  month: "2-digit",
});
export const stampFormat = new Intl.DateTimeFormat("de-DE", {
  timeZone: "Europe/Berlin",
  day: "2-digit",
  month: "2-digit",
  year: "numeric",
  hour: "2-digit",
  minute: "2-digit",
});
/** Datum für <input type="date"> in deutscher Zeit. */
export const inputDay = (date: Date | null) =>
  date
    ? new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Berlin" }).format(
        date,
      )
    : "";

export function DueBadge({
  dueAt,
  overdue,
}: {
  dueAt: Date | null;
  overdue: boolean;
}) {
  if (!dueAt) return null;
  return (
    <span className={"badge" + (overdue ? " is-alert" : "")}>
      {overdue ? "Überfällig seit " : "Bis "}
      {dayFormat.format(dueAt)}
    </span>
  );
}

export function DamageForm() {
  return (
    <WorkForm operation="damage" label="Schaden melden" variant="default">
      <label>
        Wo?
        <input
          name="location"
          required
          maxLength={160}
          placeholder="z. B. Halle, Getränkeraum"
        />
      </label>
      <label>
        Was ist kaputt?
        <textarea
          name="description"
          required
          maxLength={4000}
          rows={3}
          placeholder="z. B. Der Kühlschrank tropft und kühlt nicht mehr."
        />
      </label>
      <PhotoInput />
      <label className="check-label">
        <input type="checkbox" name="highPriority" />
        Dringend (z. B. Verletzungsgefahr oder Wasser läuft aus)
      </label>
    </WorkForm>
  );
}

export function TaskForm({
  users,
  task,
  eventId,
}: {
  users: { id: string; name: string }[];
  /** Neue Aufgabe gehört zu dieser Veranstaltung. */
  eventId?: string;
  task?: {
    id: string;
    title: string;
    description: string;
    assigneeId: string | null;
    dueAt: Date | null;
    highPriority: boolean;
  };
}) {
  return (
    <WorkForm
      operation="task"
      label={task ? "Änderungen speichern" : "Aufgabe anlegen"}
      variant={task ? "outline" : "default"}
    >
      <input type="hidden" name="id" value={task?.id ?? ""} />
      {eventId && <input type="hidden" name="eventId" value={eventId} />}
      <label>
        Was ist zu tun?
        <input
          name="title"
          required
          maxLength={160}
          defaultValue={task?.title}
          placeholder="z. B. Ballwagen reparieren lassen"
        />
      </label>
      <label>
        Beschreibung (freiwillig)
        <textarea
          name="description"
          maxLength={4000}
          rows={3}
          defaultValue={task?.description}
        />
      </label>
      <div className="form-grid">
        <label>
          Wer erledigt es?
          <select name="assigneeId" defaultValue={task?.assigneeId ?? ""}>
            <option value="">Noch niemand</option>
            {users.map((u) => (
              <option key={u.id} value={u.id}>
                {u.name}
              </option>
            ))}
          </select>
        </label>
        <label>
          Bis wann? (freiwillig)
          <input
            name="dueAt"
            type="date"
            defaultValue={inputDay(task?.dueAt ?? null)}
          />
        </label>
      </div>
      <label className="check-label">
        <input
          type="checkbox"
          name="highPriority"
          defaultChecked={task?.highPriority}
        />
        Dringend
      </label>
    </WorkForm>
  );
}
