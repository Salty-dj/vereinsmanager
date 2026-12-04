import Link from "next/link";
import type { EventDetail } from "@/lib/events";
import { taskStatusLabels } from "@/lib/work-input";
import { EventForm } from "@/components/event-form";
import { EventFields, eventDay, eventTime } from "@/components/events-view";
import { DueBadge, TaskForm, inputDay } from "@/components/task-parts";

const money = new Intl.NumberFormat("de-DE", {
  style: "currency",
  currency: "EUR",
});
const euro = (cents: number) => money.format(cents / 100);

function Shifts({ data }: { data: EventDetail }) {
  const { shifts, staffing, rights, event } = data;
  const missing = staffing.required - staffing.assigned;
  return (
    <section className="panel padded stack" id="personal">
      <div className="event-section-head">
        <h2>Helfer und Dienste</h2>
        {shifts.length > 0 && (
          <span
            className={"badge" + (missing > 0 ? " is-alert" : " is-done")}
          >
            {staffing.assigned} von {staffing.required} Helfern eingeteilt
          </span>
        )}
      </div>
      {shifts.length === 0 ? (
        <p className="muted">
          Noch keine Dienste. Dienste legst du unter „Dienste“ an und wählst
          dort diese Veranstaltung aus.
        </p>
      ) : (
        <ul className="rows event-rows">
          {shifts.map((s) => (
            <li key={s.id}>
              <span className="row-date">
                {eventDay.format(s.startsAt)}
                <small>
                  {eventTime.format(s.startsAt)}–{eventTime.format(s.endsAt)}
                </small>
              </span>
              <span>
                <strong>
                  {s.type}
                  {s.team && ` · ${s.team}`}
                </strong>
                <small>
                  {s.location}
                  {s.status === "CANCELLED" ? (
                    <span className="badge">Abgesagt</span>
                  ) : (
                    <span
                      className={
                        "badge" +
                        (s.assigned < s.required ? " is-alert" : " is-done")
                      }
                    >
                      {s.assigned} / {s.required} Helfer
                    </span>
                  )}
                </small>
                {(s.plannedChecklist || s.checklists.length > 0) && (
                  <small>
                    Checkliste:{" "}
                    {s.checklists.length > 0
                      ? s.checklists.map((c) =>
                          rights.club ? (
                            <Link key={c.id} href={`/checklisten/${c.id}`}>
                              {c.title} ({c.done ? "erledigt" : "begonnen"})
                            </Link>
                          ) : (
                            <span key={c.id}>
                              {c.title} ({c.done ? "erledigt" : "begonnen"})
                            </span>
                          ),
                        )
                      : `${s.plannedChecklist} (noch nicht gestartet)`}
                  </small>
                )}
              </span>
            </li>
          ))}
        </ul>
      )}
      {rights.club && !event.closedAt && (
        <p>
          <Link
            className="return-link"
            href={`/dienste?veranstaltung=${event.id}#neuer-dienst`}
          >
            Dienst für diese Veranstaltung anlegen
          </Link>
        </p>
      )}
    </section>
  );
}

function Tasks({
  data,
  users,
}: {
  data: EventDetail;
  users: { id: string; name: string }[];
}) {
  const { tasks, rights, event } = data;
  return (
    <section className="panel padded stack" id="aufgaben">
      <h2>Aufgaben</h2>
      {tasks.length === 0 ? (
        <p className="muted">Keine Aufgaben zu dieser Veranstaltung.</p>
      ) : (
        <ul className="task-list">
          {tasks.map((t) => (
            <li key={t.id}>
              <Link href={`/aufgaben/${t.id}`} className="task-link">
                <strong>{t.title}</strong>
                <span className="task-meta">
                  <span
                    className={
                      "badge" +
                      (t.status === "DONE"
                        ? " is-done"
                        : t.status === "IN_PROGRESS"
                          ? " is-open"
                          : "")
                    }
                  >
                    {taskStatusLabels[t.status]}
                  </span>
                  {t.highPriority && t.status !== "DONE" && (
                    <span className="badge is-alert">Dringend</span>
                  )}
                  <DueBadge
                    dueAt={t.dueAt}
                    overdue={
                      t.status !== "DONE" && !!t.dueAt && t.dueAt < new Date()
                    }
                  />
                </span>
                <small className="muted">
                  {t.assignee
                    ? `${t.assignee.name} kümmert sich`
                    : "Noch niemand zugewiesen"}
                </small>
              </Link>
            </li>
          ))}
        </ul>
      )}
      {rights.club && !event.closedAt && (
        <details>
          <summary>Aufgabe für diese Veranstaltung anlegen</summary>
          <TaskForm users={users} eventId={event.id} />
        </details>
      )}
    </section>
  );
}

function Articles({ data }: { data: EventDetail }) {
  const { articles, rights, event, products, warehouses } = data;
  const open = !event.closedAt;
  const needed = articles.filter((a) => a.missing > 0);
  return (
    <section className="panel padded stack" id="artikel">
      <h2>Artikel aus dem Lager</h2>
      <p className="muted">
        Reserviere, was du für die Veranstaltung brauchst. Fehlt etwas im
        Lager, steht es unten im Einkaufsbedarf.
      </p>
      {articles.length > 0 && (
        <div className="table-scroll">
          <table className="week-sheet stock-table">
            <thead>
              <tr>
                <th scope="col">Artikel</th>
                <th scope="col" className="num">
                  Geplant
                </th>
                <th scope="col" className="num">
                  Im Lager
                </th>
                <th scope="col" className="num">
                  Fehlt
                </th>
                {rights.plan && open && <th scope="col">Ändern</th>}
              </tr>
            </thead>
            <tbody>
              {articles.map((a) => (
                <tr key={a.id} className={a.missing > 0 ? "is-low" : undefined}>
                  <td>
                    <strong>{a.product}</strong>
                    <small className="muted">
                      {a.warehouse}
                      {a.reservedByOthers > 0 &&
                        ` · ${a.reservedByOthers} für andere Veranstaltungen reserviert`}
                    </small>
                  </td>
                  <td className="num">
                    {a.quantity} {a.unit}
                  </td>
                  <td className="num">{a.onHand}</td>
                  <td className="num">{a.missing || "–"}</td>
                  {rights.plan && open && (
                    <td>
                      <EventForm
                        operation="reserve"
                        label="Speichern"
                        compact
                        className="stock-inline event-qty-form"
                      >
                        <input type="hidden" name="eventId" value={event.id} />
                        <input
                          type="hidden"
                          name="productId"
                          value={a.productId}
                        />
                        <input
                          type="hidden"
                          name="warehouseId"
                          value={a.warehouseId}
                        />
                        <input
                          className="qty-input"
                          name="quantity"
                          type="number"
                          min={0}
                          max={100000}
                          inputMode="numeric"
                          aria-label={`Menge ${a.product}, 0 entfernt den Artikel`}
                          defaultValue={a.quantity}
                        />
                      </EventForm>
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {rights.plan && open && products.length > 0 && warehouses.length > 0 && (
        <details>
          <summary>Artikel hinzufügen</summary>
          <EventForm operation="reserve" label="Artikel planen" variant="default">
            <input type="hidden" name="eventId" value={event.id} />
            <div className="form-grid">
              <label>
                Artikel
                <select name="productId" required defaultValue="">
                  <option value="" disabled>
                    Bitte wählen
                  </option>
                  {products.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name} ({p.unit})
                    </option>
                  ))}
                </select>
              </label>
              <label>
                Aus Lagerort
                <select name="warehouseId" defaultValue={warehouses[0].id}>
                  {warehouses.map((w) => (
                    <option key={w.id} value={w.id}>
                      {w.name}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                Menge
                <input
                  name="quantity"
                  type="number"
                  min={1}
                  max={100000}
                  inputMode="numeric"
                  required
                  placeholder="z. B. 24"
                />
              </label>
            </div>
          </EventForm>
        </details>
      )}
      {rights.plan && open && products.length === 0 && (
        <p className="muted">
          Im Lager sind noch keine Artikel angelegt.
        </p>
      )}
      {articles.length > 0 && (
        <div className="stack event-need">
          <h3>Einkaufsbedarf</h3>
          {needed.length === 0 ? (
            <p className="muted">Alles Geplante ist im Lager vorhanden.</p>
          ) : (
            <>
              <ul className="rows">
                {needed.map((a) => (
                  <li key={a.id}>
                    <span>
                      <strong>
                        {a.missing} {a.unit} {a.product}
                      </strong>
                      <small>
                        {a.supplier ? `bei ${a.supplier}` : "Kein Lieferant hinterlegt"}{" "}
                        · ca. {euro(a.missingCents)}
                      </small>
                    </span>
                  </li>
                ))}
              </ul>
              {rights.plan && (
                <p>
                  <Link className="return-link" href="/lager/bestellungen">
                    Zu den Bestellungen
                  </Link>
                </p>
              )}
            </>
          )}
        </div>
      )}
    </section>
  );
}

function Budget({ data }: { data: EventDetail }) {
  const { budget, transactions, event } = data;
  return (
    <section className="panel padded stack" id="budget">
      <h2>Budget</h2>
      <div className="tally stock-tally event-tally">
        <div className="tally-cell">
          <span className="field-label">Budget</span>
          <strong>{euro(budget.budgetCents)}</strong>
          <small>eingeplant</small>
        </div>
        <div className="tally-cell">
          <span className="field-label">Ausgaben</span>
          <strong>{euro(budget.expenses)}</strong>
          <small>schon gebucht</small>
        </div>
        <div className="tally-cell">
          <span className="field-label">Einkauf</span>
          <strong>{euro(budget.purchaseCents)}</strong>
          <small>geschätzt, fehlt im Lager</small>
        </div>
        <div
          className={"tally-cell" + (budget.leftCents < 0 ? " is-open" : "")}
        >
          <span className="field-label">Noch frei</span>
          <strong>{euro(budget.leftCents)}</strong>
          <small>
            {budget.income > 0
              ? `Einnahmen: ${euro(budget.income)}`
              : "ohne Einnahmen"}
          </small>
        </div>
      </div>
      {transactions.length > 0 && (
        <ul className="rows">
          {transactions.map((t) => (
            <li key={t.id} className="event-money-row">
              <span>
                <strong>
                  {t.amountCents < 0 ? "Ausgabe" : "Einnahme"}:{" "}
                  {euro(Math.abs(t.amountCents))}
                </strong>
                <small>
                  {t.description} · {eventDay.format(t.bookedAt)}
                </small>
              </span>
              {t.fromTill ? (
                <span className="badge">Theke</span>
              ) : (
                <EventForm
                  operation="removeFinance"
                  label="Entfernen"
                  compact
                  confirm="Diese Buchung entfernen?"
                >
                  <input type="hidden" name="transactionId" value={t.id} />
                </EventForm>
              )}
            </li>
          ))}
        </ul>
      )}
      <details>
        <summary>Ausgabe oder Einnahme eintragen</summary>
        <EventForm operation="finance" label="Eintragen" variant="default">
          <input type="hidden" name="eventId" value={event.id} />
          <div className="form-grid">
            <label>
              Art
              <select name="kind" defaultValue="expense">
                <option value="expense">Ausgabe</option>
                <option value="income">Einnahme</option>
              </select>
            </label>
            <label>
              Betrag in Euro
              <input
                name="amount"
                inputMode="decimal"
                required
                maxLength={12}
                placeholder="z. B. 45,90"
              />
            </label>
            <label>
              Wofür?
              <input
                name="description"
                required
                maxLength={200}
                placeholder="z. B. Brötchen beim Bäcker"
              />
            </label>
            <label>
              Datum
              <input
                name="day"
                type="date"
                required
                defaultValue={inputDay(new Date())}
              />
            </label>
          </div>
        </EventForm>
      </details>
    </section>
  );
}

function FollowUp({ data }: { data: EventDetail }) {
  const { event, articles, rights } = data;
  if (event.closedAt)
    return (
      <section className="panel padded stack" id="nachbereitung">
        <div className="event-section-head">
          <h2>Nachbereitung</h2>
          <span className="badge is-done">Abgeschlossen</span>
        </div>
        <p className="muted">
          Abgeschlossen am {eventDay.format(event.closedAt)}. Der Verbrauch ist
          im Lager gebucht.
        </p>
        {rights.manage ? (
          <EventForm operation="followUp" label="Notizen speichern">
            <input type="hidden" name="eventId" value={event.id} />
            <label>
              Notizen
              <textarea
                name="followUp"
                maxLength={4000}
                rows={4}
                defaultValue={event.followUp}
              />
            </label>
          </EventForm>
        ) : (
          event.followUp && <p className="task-text">{event.followUp}</p>
        )}
        {rights.club && (
          <EventForm
            operation="reopen"
            label="Wieder öffnen"
            confirm="Wieder öffnen? Der gebuchte Verbrauch bleibt im Lager gebucht."
          >
            <input type="hidden" name="eventId" value={event.id} />
          </EventForm>
        )}
      </section>
    );
  if (!rights.plan) return null;
  const started = event.startsAt <= new Date();
  return (
    <section className="panel padded stack" id="nachbereitung">
      <h2>Nachbereitung</h2>
      <p className="muted">
        {started
          ? "Trage ein, was tatsächlich verbraucht wurde. Beim Abschließen wird das im Lager abgebucht, und die Reservierungen werden aufgehoben."
          : "Nach der Veranstaltung trägst du hier den Verbrauch ein und schließt ab."}
      </p>
      <EventForm
        operation="close"
        label="Nachbereitung abschließen"
        variant={started ? "default" : "outline"}
        confirm="Nachbereitung abschließen und Verbrauch im Lager abbuchen?"
      >
        <input type="hidden" name="eventId" value={event.id} />
        {articles.length > 0 && (
          <div className="table-scroll">
            <table className="week-sheet stock-table">
              <thead>
                <tr>
                  <th scope="col">Artikel</th>
                  <th scope="col" className="num">
                    Geplant
                  </th>
                  <th scope="col" className="num">
                    Verbraucht
                  </th>
                </tr>
              </thead>
              <tbody>
                {articles.map((a) => (
                  <tr key={a.id}>
                    <td>
                      <strong>{a.product}</strong>
                      <small className="muted">{a.warehouse}</small>
                    </td>
                    <td className="num">
                      {a.quantity} {a.unit}
                    </td>
                    <td className="num">
                      <input
                        className="qty-input"
                        name={`used:${a.id}`}
                        type="number"
                        min={0}
                        max={100000}
                        inputMode="numeric"
                        aria-label={`Verbraucht: ${a.product}`}
                        placeholder="0"
                      />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <label>
          Was lief gut, was nicht? (freiwillig)
          <textarea
            name="followUp"
            maxLength={4000}
            rows={4}
            defaultValue={event.followUp}
            placeholder="z. B. Zu wenig Kuchen, nächstes Mal 2 Helfer mehr an der Kasse"
          />
        </label>
      </EventForm>
    </section>
  );
}

export function EventDetailView({
  data,
  users,
}: {
  data: EventDetail;
  users: { id: string; name: string }[];
}) {
  const { event, rights } = data;
  return (
    <div className="stack duty-module">
      <p>
        <Link className="return-link" href="/veranstaltungen">
          Alle Veranstaltungen
        </Link>
      </p>
      <header className="page-intro">
        <div>
          <h1>{event.title}</h1>
          <p>
            {event.type} · {eventDay.format(event.startsAt)},{" "}
            {eventTime.format(event.startsAt)}–{eventTime.format(event.endsAt)}{" "}
            Uhr · {event.location}
            {event.manager && ` · verantwortlich: ${event.manager}`}
          </p>
        </div>
      </header>
      {event.description && (
        <section className="panel padded">
          <p className="task-text">{event.description}</p>
        </section>
      )}

      <Shifts data={data} />
      <Tasks data={data} users={users} />
      {(rights.plan || rights.money) && <Articles data={data} />}
      {rights.money && <Budget data={data} />}
      <FollowUp data={data} />

      {rights.manage && (
        <section className="panel padded stack" id="bearbeiten">
          <h2>Veranstaltung bearbeiten</h2>
          <details>
            <summary>Name, Zeit, Ort und Budget ändern</summary>
            <EventForm operation="event" label="Änderungen speichern">
              <EventFields
                event={event}
                members={data.members}
                club={rights.club}
              />
            </EventForm>
          </details>
          {rights.club && !event.closedAt && (
            <EventForm
              operation="delete"
              label="Veranstaltung löschen"
              confirm="Veranstaltung wirklich löschen? Dienste und Aufgaben bleiben erhalten."
            >
              <input type="hidden" name="eventId" value={event.id} />
            </EventForm>
          )}
        </section>
      )}
    </div>
  );
}
