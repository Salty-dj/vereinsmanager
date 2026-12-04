import Link from "next/link";
import type { TillDetail } from "@/lib/till";
import { paymentLabels } from "@/lib/till-input";
import { TillForm } from "@/components/till-form";
import { TillRegister } from "@/components/till-register";
import { DifferenceBadge, euro } from "@/components/till-view";
import { eventDay, eventTime } from "@/components/events-view";

function Tally({ data }: { data: TillDetail }) {
  const { totals, session } = data;
  return (
    <div className="tally stock-tally event-tally">
      <div className="tally-cell">
        <span className="field-label">Umsatz</span>
        <strong>{euro(totals.total)}</strong>
        <small>
          {totals.count} {totals.count === 1 ? "Verkauf" : "Verkäufe"}
          {totals.cancelled > 0 && `, ${totals.cancelled} storniert`}
        </small>
      </div>
      <div className="tally-cell">
        <span className="field-label">Bar</span>
        <strong>{euro(totals.cash)}</strong>
        <small>Wechselgeld: {euro(session.openingCents)}</small>
      </div>
      <div className="tally-cell">
        <span className="field-label">Karte</span>
        <strong>{euro(totals.card)}</strong>
        <small>Sonstiges: {euro(totals.other)}</small>
      </div>
      <div className="tally-cell">
        <span className="field-label">
          {session.closedAt ? "Gezählt" : "Soll in der Kasse"}
        </span>
        <strong>
          {euro(
            session.closedAt
              ? (session.countedCents ?? 0)
              : session.expectedCents,
          )}
        </strong>
        <small>
          {session.closedAt
            ? `Soll: ${euro(session.expectedCents)}`
            : "Wechselgeld + Bar"}
        </small>
      </div>
    </div>
  );
}

function Sales({ data }: { data: TillDetail }) {
  const open = !data.session.closedAt;
  if (data.sales.length === 0) return null;
  return (
    <section className="panel padded stack" id="verkaeufe">
      <h2>Verkäufe</h2>
      <ul className="rows event-rows">
        {data.sales.map((s) => (
          <li key={s.id} className="event-money-row">
            <span>
              <strong className={s.cancelled ? "till-cancelled" : undefined}>
                {euro(s.totalCents)} · {paymentLabels[s.payment]}
              </strong>
              <small>
                {eventTime.format(s.createdAt)} Uhr ·{" "}
                {s.items.map((i) => `${i.quantity}× ${i.name}`).join(", ")}
                {s.seller && ` · ${s.seller}`}
              </small>
              {s.cancelled && (
                <small>
                  Storniert
                  {s.cancelledBy && ` von ${s.cancelledBy}`}:{" "}
                  {s.cancellationReason}
                </small>
              )}
            </span>
            {s.cancelled ? (
              <span className="badge">Storniert</span>
            ) : open ? (
              <details className="till-storno">
                <summary>Stornieren</summary>
                <TillForm
                  operation="cancel"
                  label="Verkauf stornieren"
                  confirm="Diesen Verkauf wirklich stornieren? Die Ware wird zurück ins Lager gebucht."
                >
                  <input type="hidden" name="saleId" value={s.id} />
                  <label>
                    Grund
                    <input
                      name="reason"
                      required
                      maxLength={200}
                      placeholder="z. B. falsch getippt"
                    />
                  </label>
                </TillForm>
              </details>
            ) : null}
          </li>
        ))}
      </ul>
    </section>
  );
}

function Close({ data }: { data: TillDetail }) {
  const { session } = data;
  if (session.closedAt)
    return (
      <section className="panel padded stack" id="abschluss">
        <div className="event-section-head">
          <h2>Kassenabschluss</h2>
          <DifferenceBadge
            cents={(session.countedCents ?? 0) - session.expectedCents}
          />
        </div>
        <p className="muted">
          Abgeschlossen am {eventDay.format(session.closedAt)} um{" "}
          {eventTime.format(session.closedAt)} Uhr
          {session.closedBy && ` von ${session.closedBy}`}. Der Umsatz
          {(session.countedCents ?? 0) !== session.expectedCents &&
            " und die Kassendifferenz"}{" "}
          {data.finance ? (
            <>
              stehen in den <Link href="/finanzen">Finanzen</Link>.
            </>
          ) : (
            "stehen in den Finanzen."
          )}
        </p>
        {session.note && <p>Notiz: {session.note}</p>}
      </section>
    );
  return (
    <section className="panel padded stack" id="abschluss">
      <h2>Kasse abschließen</h2>
      <p className="muted">
        Am Ende das Bargeld zählen (mit Wechselgeld). In der Kasse sollten{" "}
        <strong>{euro(session.expectedCents)}</strong> sein. Nach dem Abschluss
        kann nichts mehr verkauft oder storniert werden.
      </p>
      <TillForm
        operation="close"
        label="Kasse abschließen"
        variant="default"
        confirm="Kasse jetzt abschließen? Danach sind keine Verkäufe mehr möglich."
      >
        <input type="hidden" name="sessionId" value={session.id} />
        <div className="form-grid">
          <label>
            Gezähltes Bargeld (Euro)
            <input
              name="counted"
              inputMode="decimal"
              required
              maxLength={12}
              placeholder={`z. B. ${(session.expectedCents / 100).toFixed(2).replace(".", ",")}`}
            />
          </label>
          <label>
            Notiz (freiwillig)
            <input
              name="note"
              maxLength={1000}
              placeholder="z. B. 5 € Trinkgeld in der Kasse"
            />
          </label>
        </div>
      </TillForm>
    </section>
  );
}

export function TillSessionView({ data }: { data: TillDetail }) {
  const { session } = data;
  return (
    <div className="stack duty-module">
      <header className="page-intro">
        <div>
          <p className="till-back">
            <Link href="/theke">← Theke</Link>
          </p>
          <h1>Kasse {session.warehouse}</h1>
          <p>
            {session.closedAt ? "Abgeschlossen" : "Offen"} · geöffnet{" "}
            {eventDay.format(session.openedAt)} um{" "}
            {eventTime.format(session.openedAt)} Uhr
            {session.openedBy && ` von ${session.openedBy}`}
            {session.event && (
              <>
                {" "}
                ·{" "}
                <Link href={`/veranstaltungen/${session.event.id}`}>
                  {session.event.title}
                </Link>
              </>
            )}
          </p>
        </div>
      </header>

      {!session.closedAt && (
        <TillRegister sessionId={session.id} products={data.products} />
      )}

      <section className="panel padded stack">
        <h2>Stand dieser Kasse</h2>
        <Tally data={data} />
        {data.sold.length > 0 && (
          <ul className="rows">
            {data.sold.map((p) => (
              <li key={p.name} className="event-money-row">
                <span>
                  <strong>
                    {p.quantity}× {p.name}
                  </strong>
                </span>
                <span>{euro(p.cents)}</span>
              </li>
            ))}
          </ul>
        )}
      </section>

      <Close data={data} />
      <Sales data={data} />
    </div>
  );
}
