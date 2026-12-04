import { ArrowRight, MapPin, ShieldCheck, Warehouse } from "lucide-react";
import Link from "next/link";
import type { getDashboard } from "@/lib/dashboard";
import { teamColor } from "@/lib/team-color";
import { WorkForm } from "@/components/work-form";
export type DashboardData = Awaited<ReturnType<typeof getDashboard>>;
const tz = "Europe/Berlin";
const dateFormat = new Intl.DateTimeFormat("de-DE", {
  weekday: "short",
  day: "2-digit",
  month: "2-digit",
  timeZone: tz,
});
const timeFormat = new Intl.DateTimeFormat("de-DE", {
  hour: "2-digit",
  minute: "2-digit",
  timeZone: tz,
});
const longDate = new Intl.DateTimeFormat("de-DE", {
  weekday: "long",
  day: "numeric",
  month: "long",
  year: "numeric",
  timeZone: tz,
});
const part = (date: Date, options: Intl.DateTimeFormatOptions) =>
  new Intl.DateTimeFormat("de-DE", { ...options, timeZone: tz }).format(date);
const money = (cents: number) =>
  new Intl.NumberFormat("de-DE", { style: "currency", currency: "EUR" }).format(
    cents / 100,
  );
// Handball-Spielzeit beginnt am 1. Juli.
function seasonLabel(today: Date) {
  const year = Number(part(today, { year: "numeric" }));
  const month = Number(part(today, { month: "numeric" }));
  const start = month >= 7 ? year : year - 1;
  const d = new Date(
    Date.UTC(year, month - 1, Number(part(today, { day: "numeric" }))),
  );
  const weekday = d.getUTCDay() || 7;
  d.setUTCDate(d.getUTCDate() + 4 - weekday);
  const firstDay = new Date(Date.UTC(d.getUTCFullYear(), 0, 1));
  const week = Math.ceil(((+d - +firstDay) / 86400000 + 1) / 7);
  return `Spielzeit ${start}/${String(start + 1).slice(2)} · Woche ${week}`;
}
/** Checkliste zum Dienst: starten oder weitermachen. */
function ShiftChecklist({
  shiftId,
  templateId,
  run,
}: {
  shiftId: string;
  templateId: string | null;
  run?: { id: string; done: boolean };
}) {
  if (!templateId) return null;
  if (run)
    return (
      <Link className="return-link" href={`/checklisten/${run.id}`}>
        {run.done ? "Checkliste ansehen ✓" : "Checkliste weitermachen"}
      </Link>
    );
  return (
    <WorkForm
      operation="start"
      label="Checkliste zum Dienst starten"
      compact
      className="shift-checklist"
    >
      <input type="hidden" name="templateId" value={templateId} />
      <input type="hidden" name="shiftId" value={shiftId} />
    </WorkForm>
  );
}

function Sheet({
  title,
  note,
  className,
  children,
}: {
  title: string;
  note?: React.ReactNode;
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <section className={"sheet" + (className ? " " + className : "")}>
      <h2 className="sheet-head">{title}</h2>
      <div className="sheet-body">{children}</div>
      {note && <p className="sheet-foot">{note}</p>}
    </section>
  );
}
function Empty({ title, text }: { title: string; text: string }) {
  return (
    <div className="empty-state">
      <h3>{title}</h3>
      <p>{text}</p>
    </div>
  );
}
export function DashboardView({
  firstName,
  data,
  today = new Date(),
}: {
  firstName: string;
  data: DashboardData;
  today?: Date;
}) {
  const [next, ...later] = data.assignments;
  const tally = [
    {
      label: "Freie Dienstplätze",
      value: data.openPositions,
      note: "noch offen",
      href: "/dienste",
      open: data.openPositions > 0,
    },
    {
      label: "Meine Dienste",
      value: data.assignments.length,
      note: "kommende Einteilungen",
      href: "/dienste?ansicht=meine",
    },
    {
      label: "Termine",
      value: data.events.length,
      note: "nächste Veranstaltungen",
    },
    {
      label: data.club ? "Offene Aufgaben" : "Meine Aufgaben",
      value: data.taskCount,
      note: "offen",
    },
  ];
  return (
    <>
      <header className="page-intro">
        <h1>Hallo {firstName}</h1>
        <p>
          {seasonLabel(today)} · {longDate.format(today)}
        </p>
      </header>
      <div className="dash-top">
        <section className="next-duty" aria-labelledby="next-duty-title">
          <h2 id="next-duty-title" className="sheet-head">
            Dein nächster Dienst
          </h2>
          {next ? (
            <div className="next-duty-grid">
              <p className="date-block">
                <small>{part(next.shift.startsAt, { weekday: "short" })}</small>
                <strong>{part(next.shift.startsAt, { day: "2-digit" })}</strong>
                <small>{part(next.shift.startsAt, { month: "short" })}</small>
              </p>
              <div className="next-duty-body">
                <p className="next-duty-name">{next.shift.type.name}</p>
                <dl className="cells">
                  <div>
                    <dt>Beginn</dt>
                    <dd>{timeFormat.format(next.shift.startsAt)} Uhr</dd>
                  </div>
                  <div>
                    <dt>Ende</dt>
                    <dd>{timeFormat.format(next.shift.endsAt)} Uhr</dd>
                  </div>
                  <div>
                    <dt>Ort</dt>
                    <dd>{next.shift.location}</dd>
                  </div>
                </dl>
                <Link className="btn btn-primary" href="/dienste?ansicht=meine">
                  Meine Dienste öffnen{" "}
                  <ArrowRight size={18} aria-hidden="true" />
                </Link>
                <ShiftChecklist
                  shiftId={next.shift.id}
                  templateId={next.shift.type.checklistTemplateId}
                  run={data.shiftRuns[next.shift.id]}
                />
              </div>
            </div>
          ) : (
            <div className="next-duty-body">
              <p className="next-duty-name">
                Du bist gerade für keinen Dienst eingeteilt.
              </p>
              <p className="muted">
                {data.openPositions > 0
                  ? `Es sind noch ${data.openPositions} Plätze frei. Trag dich gern ein.`
                  : "Sobald neue Dienste geplant sind, findest du sie in der Dienstübersicht."}
              </p>
              <Link className="btn btn-primary" href="/dienste">
                Freie Dienste ansehen{" "}
                <ArrowRight size={18} aria-hidden="true" />
              </Link>
            </div>
          )}
        </section>
        <section className="tally" aria-label="Aktuelle Zahlen">
          {tally.map((t) => {
            const body = (
              <>
                <span className="field-label">{t.label}</span>
                <strong>{t.value}</strong>
                <small>{t.note}</small>
              </>
            );
            return t.href ? (
              <Link
                key={t.label}
                href={t.href}
                className={"tally-cell" + (t.open ? " is-open" : "")}
              >
                {body}
              </Link>
            ) : (
              <div key={t.label} className="tally-cell">
                {body}
              </div>
            );
          })}
        </section>
      </div>
      <div className="dashboard-grid">
        <div className="dash-main">
          <Sheet
            title="Dienste der nächsten 7 Tage"
            note={
              <Link href="/dienste">
                Alle Dienste ansehen <ArrowRight size={16} aria-hidden="true" />
              </Link>
            }
          >
            {data.weekShifts.length ? (
              <table className="week-sheet">
                <thead>
                  <tr>
                    <th scope="col">Nr.</th>
                    <th scope="col">Tag</th>
                    <th scope="col">Dienst</th>
                    <th scope="col">Plätze</th>
                  </tr>
                </thead>
                <tbody>
                  {data.weekShifts.map((shift, index) => (
                    <tr key={shift.id}>
                      <td className="week-nr">
                        {String(index + 1).padStart(2, "0")}
                      </td>
                      <td className="week-day">
                        <strong>{dateFormat.format(shift.startsAt)}</strong>
                        <span>
                          {timeFormat.format(shift.startsAt)}–
                          {timeFormat.format(shift.endsAt)} Uhr
                        </span>
                      </td>
                      <td>
                        <strong>{shift.typeName}</strong>
                        <span className="team-key">
                          <i
                            style={{ background: teamColor(shift.teamName) }}
                          />
                          {shift.teamName ?? "Vereinsweit"}
                        </span>
                      </td>
                      <td>
                        <ul className="slots" aria-label="Plätze">
                          {shift.taken.map((slot) => (
                            <li
                              key={slot.id}
                              className={slot.mine ? "is-mine" : "is-taken"}
                            >
                              {slot.label}
                            </li>
                          ))}
                          {Array.from({ length: shift.open }, (_, i) => (
                            <li key={`frei-${i}`} className="is-open">
                              <Link href={`/dienste#${shift.id}`}>
                                Eintragen
                              </Link>
                            </li>
                          ))}
                        </ul>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            ) : (
              <Empty
                title="In den nächsten 7 Tagen keine Dienste"
                text="Sobald Dienste geplant sind, erscheinen sie hier mit ihren freien Plätzen."
              />
            )}
          </Sheet>
          {later.length > 0 && (
            <Sheet title="Weitere Dienste von dir">
              <ul className="rows">
                {later.map((a) => (
                  <li key={a.id}>
                    <span className="row-date">
                      {dateFormat.format(a.shift.startsAt)}
                    </span>
                    <span>
                      <strong>{a.shift.type.name}</strong>
                      <small>
                        {timeFormat.format(a.shift.startsAt)}–
                        {timeFormat.format(a.shift.endsAt)} Uhr ·{" "}
                        {a.shift.location}
                      </small>
                      <ShiftChecklist
                        shiftId={a.shift.id}
                        templateId={a.shift.type.checklistTemplateId}
                        run={data.shiftRuns[a.shift.id]}
                      />
                    </span>
                  </li>
                ))}
              </ul>
            </Sheet>
          )}
        </div>
        <div className="dash-side">
          <Sheet
            title="Spieltage & Termine"
            note={
              <Link href="/veranstaltungen">
                Alle Veranstaltungen <ArrowRight size={16} aria-hidden="true" />
              </Link>
            }
          >
            {data.events.length ? (
              <ul className="rows">
                {data.events.map((e) => (
                  <li key={e.id}>
                    <span className="row-date">
                      {dateFormat.format(e.startsAt)}
                    </span>
                    <span>
                      <strong>
                        <Link href={`/veranstaltungen/${e.id}`}>{e.title}</Link>
                      </strong>
                      <small>
                        <MapPin size={16} aria-hidden="true" /> {e.location} ·{" "}
                        {timeFormat.format(e.startsAt)} Uhr
                      </small>
                    </span>
                  </li>
                ))}
              </ul>
            ) : (
              <Empty
                title="Noch keine Termine geplant"
                text="Sobald unter „Veranstaltungen“ etwas angelegt ist, erscheinen hier die nächsten Spieltage und Vereinstermine."
              />
            )}
          </Sheet>
          <Sheet
            title={data.club ? "Offene Aufgaben" : "Meine Aufgaben"}
            note={
              <Link href="/aufgaben">
                Alle Aufgaben <ArrowRight size={16} aria-hidden="true" />
              </Link>
            }
          >
            {data.openTasks.length ? (
              <ul className="rows">
                {data.openTasks.map((t) => (
                  <li key={t.id}>
                    <span className="row-date">
                      {t.dueAt ? dateFormat.format(t.dueAt) : "–"}
                    </span>
                    <span>
                      <Link href={`/aufgaben/${t.id}`}>
                        <strong>{t.title}</strong>
                      </Link>
                      <small>
                        {t.dueAt
                          ? "Fällig an diesem Tag"
                          : "Ohne Fälligkeitsdatum"}
                      </small>
                    </span>
                    {t.highPriority && (
                      <span className="badge is-open">Wichtig</span>
                    )}
                  </li>
                ))}
              </ul>
            ) : (
              <Empty
                title="Alles erledigt"
                text="Etwas kaputt? Unter Aufgaben kannst du einen Schaden melden."
              />
            )}
          </Sheet>
          <Sheet
            title="Mitteilungen"
            note={
              <>
                <ShieldCheck size={16} aria-hidden="true" /> Nur für dein
                Benutzerkonto sichtbar.
              </>
            }
          >
            {data.notifications.length ? (
              <ul className="rows">
                {data.notifications.map((n) => (
                  <li key={n.id} className={n.readAt ? undefined : "is-new"}>
                    <span className="row-date">
                      {dateFormat.format(n.createdAt)}
                    </span>
                    <span>
                      <strong>{n.title}</strong>
                      <small>{n.body}</small>
                    </span>
                    {!n.readAt && <span className="badge is-open">Neu</span>}
                  </li>
                ))}
              </ul>
            ) : (
              <Empty
                title="Du bist auf dem aktuellen Stand"
                text="Es liegen keine persönlichen Mitteilungen vor."
              />
            )}
          </Sheet>
        </div>
      </div>
      {(data.club || data.stock || data.finance) && (
        <section className="admin-overview" aria-labelledby="admin-title">
          <div className="section-heading">
            <h2 id="admin-title">Verwaltung</h2>
            <span className="badge">Nach deiner Berechtigung</span>
          </div>
          <div className="admin-metrics">
            {data.club && (
              <div>
                <h3>Dienstbesetzung</h3>
                <strong>
                  {data.coverage === null ? "–" : `${data.coverage} %`}
                </strong>
                <div
                  className="progress-track"
                  role="img"
                  aria-label={`${data.coverage ?? 0} Prozent besetzt`}
                >
                  <span style={{ width: `${data.coverage ?? 0}%` }} />
                </div>
                <small>
                  {data.coverage === null
                    ? "Noch keine Dienste geplant"
                    : "Anteil besetzter Plätze"}
                </small>
              </div>
            )}
            {data.stock && (
              <div>
                <h3>Lagerwert</h3>
                <strong>{money(data.stockValueCents)}</strong>
                <small>
                  {data.stockWarnings.length} Artikel unter Mindestbestand
                </small>
              </div>
            )}
            {data.finance && (
              <Link href="/finanzen" className="admin-metric-link">
                <h3>Einnahmen minus Ausgaben</h3>
                <strong>{money(data.financeCents)}</strong>
                <small>Summe aller Buchungen · zu den Finanzen</small>
              </Link>
            )}
          </div>
          {data.stock && data.stockWarnings.length > 0 && (
            <div className="stock-warnings">
              <h3>
                <Warehouse size={18} aria-hidden="true" />
                Mindestbestandswarnungen
              </h3>
              {data.stockWarnings.map((p) => (
                <p key={p.id}>
                  {p.name}: {p.quantity} {p.unit} · Mindestbestand{" "}
                  {p.minimumStock}
                </p>
              ))}
              <Link className="return-link" href="/lager">
                Zum Lager →
              </Link>
            </div>
          )}
          {data.teamHours.length > 0 && (
            <div className="team-hours">
              <h3>Dienststunden nach Mannschaft</h3>
              <p className="muted">
                Bei Mehrfachzugehörigkeit wird die Person in jeder zugehörigen
                Mannschaft berücksichtigt.
              </p>
              {data.teamHours.map((t) => (
                <div key={t.name}>
                  <span className="team-key">
                    <i style={{ background: teamColor(t.name) }} />
                    {t.name}
                  </span>
                  <strong>
                    {t.hours.toLocaleString("de-DE", {
                      maximumFractionDigits: 1,
                    })}{" "}
                    Std.
                  </strong>
                </div>
              ))}
            </div>
          )}
        </section>
      )}
      <p className="foundation-note">
        <ShieldCheck size={18} aria-hidden="true" />
        Anmeldung, Rollen und Datenbank sind eingerichtet. Die Fachmodule werden
        nacheinander ergänzt.{" "}
        <Link href="/konto#ausbau">Entwicklungsstand ansehen</Link>
      </p>
    </>
  );
}
