import Link from "next/link";
import type { FinanceOverview } from "@/lib/till";
import { TillForm } from "@/components/till-form";
import { DifferenceBadge, euro } from "@/components/till-view";
import { eventDay } from "@/components/events-view";
import { inputDay } from "@/components/task-parts";

const monthName = (month: string) =>
  new Intl.DateTimeFormat("de-DE", {
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  }).format(new Date(`${month}-15T12:00:00Z`));

function Entry({ data }: { data: FinanceOverview }) {
  return (
    <details>
      <summary>Einnahme oder Ausgabe eintragen</summary>
      <TillForm operation="entry" label="Buchung speichern" variant="default">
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
              placeholder="z. B. Getränke beim Großhandel"
            />
          </label>
          <label>
            Kostenstelle
            <input
              name="costCenter"
              required
              maxLength={60}
              list="kostenstellen"
              placeholder="z. B. Einkauf"
            />
            <datalist id="kostenstellen">
              {data.costCenterOptions.map((c) => (
                <option key={c} value={c} />
              ))}
            </datalist>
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
          <label>
            Veranstaltung (freiwillig)
            <select name="eventId" defaultValue="">
              <option value="">Keine</option>
              {data.events.map((e) => (
                <option key={e.id} value={e.id}>
                  {e.title} · {eventDay.format(e.startsAt)}
                </option>
              ))}
            </select>
          </label>
        </div>
      </TillForm>
    </details>
  );
}

export function FinanceView({
  data,
  current,
}: {
  data: FinanceOverview;
  current: string;
}) {
  return (
    <div className="stack duty-module">
      <header className="page-intro">
        <div>
          <h1>Finanzen</h1>
          <p>
            Einnahmen und Ausgaben des Vereins: Thekenumsätze kommen
            automatisch aus dem Kassenabschluss, Ausgaben von Veranstaltungen
            aus deren Budget. Alles andere trägst du hier ein.
          </p>
        </div>
      </header>

      <nav className="finance-months" aria-label="Monat wählen">
        <Link href={`/finanzen?monat=${data.previous}`}>
          ← {monthName(data.previous)}
        </Link>
        <strong>{monthName(data.month)}</strong>
        {data.month < current ? (
          <Link href={`/finanzen?monat=${data.next}`}>
            {monthName(data.next)} →
          </Link>
        ) : (
          <span />
        )}
      </nav>

      <section className="panel padded stack">
        <h2>Überblick {monthName(data.month)}</h2>
        <div className="tally stock-tally event-tally">
          <div className="tally-cell">
            <span className="field-label">Einnahmen</span>
            <strong>{euro(data.income)}</strong>
            <small>in diesem Monat</small>
          </div>
          <div className="tally-cell">
            <span className="field-label">Ausgaben</span>
            <strong>{euro(data.expenses)}</strong>
            <small>in diesem Monat</small>
          </div>
          <div
            className={"tally-cell" + (data.resultCents < 0 ? " is-open" : "")}
          >
            <span className="field-label">Ergebnis</span>
            <strong>{euro(data.resultCents)}</strong>
            <small>Einnahmen minus Ausgaben</small>
          </div>
          <div className="tally-cell">
            <span className="field-label">Gesamtstand</span>
            <strong>{euro(data.balanceCents)}</strong>
            <small>alle Buchungen bisher</small>
          </div>
        </div>
        {data.centers.length > 0 && (
          <table className="finance-table">
            <caption className="sr-only">Nach Kostenstelle</caption>
            <thead>
              <tr>
                <th scope="col">Kostenstelle</th>
                <th scope="col">Einnahmen</th>
                <th scope="col">Ausgaben</th>
                <th scope="col">Ergebnis</th>
              </tr>
            </thead>
            <tbody>
              {data.centers.map((c) => (
                <tr key={c.name}>
                  <th scope="row">{c.name}</th>
                  <td>{euro(c.income)}</td>
                  <td>{euro(c.expenses)}</td>
                  <td>{euro(c.income - c.expenses)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>

      <section className="panel padded stack" id="buchungen">
        <h2>Buchungen</h2>
        <Entry data={data} />
        {data.transactions.length === 0 ? (
          <p className="muted">In diesem Monat gibt es noch keine Buchungen.</p>
        ) : (
          <ul className="rows event-rows">
            {data.transactions.map((t) => (
              <li key={t.id} className="event-money-row">
                <span>
                  <strong
                    className={t.amountCents < 0 ? "finance-out" : "finance-in"}
                  >
                    {t.amountCents < 0 ? "−" : "+"}
                    {euro(Math.abs(t.amountCents))} · {t.description}
                  </strong>
                  <small>
                    {eventDay.format(t.bookedAt)} · {t.costCenter}
                    {t.event && (
                      <>
                        {" · "}
                        <Link href={`/veranstaltungen/${t.event.id}`}>
                          {t.event.title}
                        </Link>
                      </>
                    )}
                  </small>
                </span>
                {t.cashSessionId ? (
                  <Link href={`/theke/${t.cashSessionId}`} className="badge">
                    Kassenabschluss
                  </Link>
                ) : (
                  <TillForm
                    operation="removeEntry"
                    label="Löschen"
                    compact
                    confirm="Diese Buchung löschen?"
                  >
                    <input type="hidden" name="transactionId" value={t.id} />
                  </TillForm>
                )}
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="panel padded stack" id="theke">
        <h2>Theke im {monthName(data.month)}</h2>
        {data.sessions.length === 0 ? (
          <p className="muted">In diesem Monat wurde keine Kasse abgeschlossen.</p>
        ) : (
          <>
            <p className="muted">
              {data.till.count} {data.till.count === 1 ? "Verkauf" : "Verkäufe"} · bar {euro(data.till.cash)} · Karte{" "}
              {euro(data.till.card)} · sonstig {euro(data.till.other)}
            </p>
            <ul className="rows event-rows">
              {data.sessions.map((s) => (
                <li key={s.id} className="event-money-row">
                  <span>
                    <Link href={`/theke/${s.id}`}>
                      <strong>
                        {s.warehouse} · {euro(s.totalCents)}
                      </strong>
                    </Link>
                    <small>{eventDay.format(s.closedAt)}</small>
                  </span>
                  <DifferenceBadge cents={s.differenceCents} />
                </li>
              ))}
            </ul>
          </>
        )}
        {data.products.length > 0 && (
          <table className="finance-table">
            <caption>Verkaufte Artikel</caption>
            <thead>
              <tr>
                <th scope="col">Artikel</th>
                <th scope="col">Menge</th>
                <th scope="col">Umsatz</th>
                <th scope="col">Einkauf (geschätzt)</th>
              </tr>
            </thead>
            <tbody>
              {data.products.map((p) => (
                <tr key={p.name}>
                  <th scope="row">{p.name}</th>
                  <td>
                    {p.quantity} {p.unit}
                  </td>
                  <td>{euro(p.cents)}</td>
                  <td>{euro(p.costCents)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>
    </div>
  );
}
