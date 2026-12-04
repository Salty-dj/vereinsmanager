import Link from "next/link";
import type { TillOverview } from "@/lib/till";
import { TillForm } from "@/components/till-form";
import { eventDay, eventTime } from "@/components/events-view";

const money = new Intl.NumberFormat("de-DE", {
  style: "currency",
  currency: "EUR",
});
export const euro = (cents: number) => money.format(cents / 100);

/** Differenz beim Kassenabschluss als Badge. */
export function DifferenceBadge({ cents }: { cents: number }) {
  if (cents === 0) return <span className="badge is-done">Kasse stimmt</span>;
  return (
    <span className="badge is-alert">
      {cents < 0 ? "Fehlbetrag" : "Überschuss"} {euro(Math.abs(cents))}
    </span>
  );
}

export function TillOverviewView({ data }: { data: TillOverview }) {
  const free = data.warehouses.filter((w) => !w.busy);
  return (
    <div className="stack duty-module">
      <header className="page-intro">
        <div>
          <h1>Theke</h1>
          <p>
            Verkäufe an der Theke erfassen. Die Ware wird direkt aus dem Lager
            gebucht, der Umsatz beim Kassenabschluss in die Finanzen.
          </p>
        </div>
      </header>

      <section className="panel padded stack">
        <h2>Offene Kassen</h2>
        {data.open.length === 0 ? (
          <p className="muted">
            Gerade ist keine Kasse offen. Öffne unten eine Kasse, um zu
            verkaufen.
          </p>
        ) : (
          <ul className="till-open-list">
            {data.open.map((s) => (
              <li key={s.id}>
                <Link href={`/theke/${s.id}`} className="till-open-card">
                  <strong>{s.warehouse}</strong>
                  <span>
                    {s.event ?? "ohne Veranstaltung"} · seit{" "}
                    {eventTime.format(s.openedAt)} Uhr
                    {s.openedBy && ` · ${s.openedBy}`}
                  </span>
                  <span className="till-open-sum">
                    {s.totals.count}{" "}
                    {s.totals.count === 1 ? "Verkauf" : "Verkäufe"} ·{" "}
                    {euro(s.totals.total)}
                  </span>
                  <span className="till-open-go">Zur Kasse →</span>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="panel padded stack" id="oeffnen">
        <h2>Kasse öffnen</h2>
        {data.warehouses.length === 0 ? (
          <p className="muted">
            Es gibt noch keinen Lagerort. Die Lagerverwaltung legt ihn unter
            „Lager &amp; Einkauf“ an.
          </p>
        ) : free.length === 0 ? (
          <p className="muted">An jedem Lagerort ist schon eine Kasse offen.</p>
        ) : (
          <TillForm operation="open" label="Kasse öffnen" variant="default">
            <div className="form-grid">
              <label>
                Lagerort (von hier wird verkauft)
                <select
                  name="warehouseId"
                  required
                  defaultValue={free.length === 1 ? free[0].id : ""}
                >
                  {free.length > 1 && <option value="">Bitte wählen</option>}
                  {free.map((w) => (
                    <option key={w.id} value={w.id}>
                      {w.name}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                Wechselgeld in der Kasse (Euro)
                <input
                  name="opening"
                  inputMode="decimal"
                  maxLength={12}
                  placeholder="z. B. 100"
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
        )}
      </section>

      {data.closed.length > 0 && (
        <section className="panel padded stack">
          <h2>Letzte Kassenabschlüsse</h2>
          <ul className="rows event-rows">
            {data.closed.map((s) => (
              <li key={s.id} className="event-money-row">
                <span>
                  <Link href={`/theke/${s.id}`}>
                    <strong>
                      {s.warehouse} · {euro(s.totals.total)}
                    </strong>
                  </Link>
                  <small>
                    {eventDay.format(s.closedAt)} ·{" "}
                    {eventTime.format(s.openedAt)}–
                    {eventTime.format(s.closedAt)} Uhr
                    {s.event && ` · ${s.event}`}
                    {s.closedBy && ` · abgeschlossen von ${s.closedBy}`}
                  </small>
                </span>
                <DifferenceBadge cents={s.differenceCents} />
              </li>
            ))}
          </ul>
        </section>
      )}

      <p className="form-note">
        Hinweis: Die Theke dient der internen Erfassung im Verein. Sie ist
        keine zertifizierte Registrierkasse. Ob für euren Verkauf eine
        Kassenpflicht gilt, bitte mit dem Steuerberater klären.
      </p>
    </div>
  );
}
