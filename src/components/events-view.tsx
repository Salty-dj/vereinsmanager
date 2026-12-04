import Link from "next/link";
import type { EventList } from "@/lib/events";
import { eventTypes, inputDateTime } from "@/lib/event-input";
import { EventForm } from "@/components/event-form";
import { PageTabs } from "@/components/page-tabs";

export const eventDay = new Intl.DateTimeFormat("de-DE", {
  timeZone: "Europe/Berlin",
  weekday: "short",
  day: "2-digit",
  month: "2-digit",
  year: "numeric",
});
export const eventTime = new Intl.DateTimeFormat("de-DE", {
  timeZone: "Europe/Berlin",
  hour: "2-digit",
  minute: "2-digit",
});

/** Felder zum Anlegen und Bearbeiten einer Veranstaltung. */
export function EventFields({
  event,
  members,
  club,
}: {
  event?: {
    id: string;
    title: string;
    type: string;
    location: string;
    startsAt: Date;
    endsAt: Date;
    description: string;
    budgetCents: number;
    managerId: string | null;
  };
  members: { id: string; name: string }[];
  club: boolean;
}) {
  return (
    <>
      <input type="hidden" name="id" value={event?.id ?? ""} />
      <div className="form-grid">
        <label>
          Name
          <input
            name="title"
            required
            maxLength={120}
            defaultValue={event?.title}
            placeholder="z. B. Heimspieltag 14. Dezember"
          />
        </label>
        <label>
          Art
          <select name="type" defaultValue={event?.type ?? "Spieltag"}>
            {eventTypes.map((t) => (
              <option key={t}>{t}</option>
            ))}
          </select>
        </label>
        <label>
          Ort
          <input
            name="location"
            required
            maxLength={120}
            defaultValue={event?.location}
            placeholder="z. B. Sporthalle"
          />
        </label>
        <label>
          Budget in Euro (freiwillig)
          <input
            name="budget"
            inputMode="decimal"
            maxLength={12}
            defaultValue={
              event?.budgetCents
                ? (event.budgetCents / 100).toFixed(2).replace(".", ",")
                : ""
            }
            placeholder="z. B. 300"
          />
        </label>
        <label>
          Beginn
          <input
            name="startsAt"
            type="datetime-local"
            required
            defaultValue={inputDateTime(event?.startsAt)}
          />
        </label>
        <label>
          Ende
          <input
            name="endsAt"
            type="datetime-local"
            required
            defaultValue={inputDateTime(event?.endsAt)}
          />
        </label>
        {club ? (
          <label>
            Verantwortlich (freiwillig)
            <select name="managerId" defaultValue={event?.managerId ?? ""}>
              <option value="">Niemand bestimmt</option>
              {members.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.name}
                </option>
              ))}
            </select>
          </label>
        ) : (
          <input type="hidden" name="managerId" value={event?.managerId ?? ""} />
        )}
      </div>
      <label>
        Beschreibung (freiwillig)
        <textarea
          name="description"
          maxLength={4000}
          rows={3}
          defaultValue={event?.description}
          placeholder="z. B. Gegner, Treffpunkt, Besonderheiten"
        />
      </label>
    </>
  );
}

const views = [
  { key: "", label: "Geplant" },
  { key: "nachbereitung", label: "Nachbereitung" },
  { key: "abgeschlossen", label: "Abgeschlossen" },
];

export function EventsView({
  data,
  view,
  members,
}: {
  data: EventList;
  view: string;
  members: { id: string; name: string }[];
}) {
  const tabs = views.map((v) => ({
    href: v.key ? `/veranstaltungen?ansicht=${v.key}` : "/veranstaltungen",
    label:
      v.key === "nachbereitung" && data.followUpCount
        ? `${v.label} (${data.followUpCount})`
        : v.label,
  }));
  const current = view
    ? `/veranstaltungen?ansicht=${view}`
    : "/veranstaltungen";
  return (
    <div className="stack duty-module">
      <header className="page-intro">
        <div>
          <h1>Veranstaltungen</h1>
          <p>
            Spieltage, Turniere und Feste planen: Helfer, Aufgaben, Artikel aus
            dem Lager und Budget an einem Ort. Danach wird nachbereitet.
          </p>
        </div>
      </header>

      {data.club && (
        <section className="panel padded stack" id="neu">
          <h2>Neue Veranstaltung</h2>
          <details>
            <summary>Veranstaltung anlegen</summary>
            <EventForm
              operation="event"
              label="Veranstaltung anlegen"
              variant="default"
            >
              <EventFields members={members} club />
            </EventForm>
          </details>
        </section>
      )}

      <PageTabs label="Veranstaltungs-Ansicht" tabs={tabs} current={current} />

      {data.events.length === 0 ? (
        <section className="panel padded empty-state">
          <h3>
            {view === "nachbereitung"
              ? "Nichts nachzubereiten"
              : view === "abgeschlossen"
                ? "Noch nichts abgeschlossen"
                : "Noch keine Veranstaltung geplant"}
          </h3>
          <p>
            {view
              ? "Sobald es etwas gibt, steht es hier."
              : data.club
                ? "Lege oben die erste Veranstaltung an."
                : "Sobald die Vereinsverwaltung etwas plant, steht es hier."}
          </p>
        </section>
      ) : (
        <ul className="task-list event-list">
          {data.events.map((e) => {
            const missing = e.staffing.required - e.staffing.assigned;
            return (
              <li key={e.id}>
                <Link href={`/veranstaltungen/${e.id}`} className="task-link">
                  <strong>{e.title}</strong>
                  <span className="task-meta">
                    <span className="badge">{e.type}</span>
                    {e.closedAt ? (
                      <span className="badge is-done">Abgeschlossen</span>
                    ) : view === "nachbereitung" ? (
                      <span className="badge is-open">
                        Nachbereitung offen
                      </span>
                    ) : null}
                    {!e.closedAt && e.shiftCount > 0 && (
                      <span
                        className={
                          "badge" + (missing > 0 ? " is-alert" : " is-done")
                        }
                      >
                        {missing > 0
                          ? `${missing} Helfer fehlen`
                          : "Alle Dienste besetzt"}
                      </span>
                    )}
                    {e.openTasks > 0 && (
                      <span className="badge">
                        {e.openTasks}{" "}
                        {e.openTasks === 1 ? "offene Aufgabe" : "offene Aufgaben"}
                      </span>
                    )}
                  </span>
                  <small className="muted">
                    {eventDay.format(e.startsAt)} ·{" "}
                    {eventTime.format(e.startsAt)}–{eventTime.format(e.endsAt)}{" "}
                    Uhr · {e.location}
                    {e.manager && ` · verantwortlich: ${e.manager}`}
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
