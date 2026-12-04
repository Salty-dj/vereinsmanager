"use client";
import { useActionState, useState } from "react";
import { Minus, Plus, Trash2 } from "lucide-react";
import { saveTill, type TillState } from "@/app/(portal)/theke/actions";
import { parseEuro } from "@/lib/stock-input";
import type { TillDetail } from "@/lib/till";

const money = new Intl.NumberFormat("de-DE", {
  style: "currency",
  currency: "EUR",
});
const euro = (cents: number) => money.format(cents / 100);
const notes = [500, 1000, 2000, 5000];

type Product = TillDetail["products"][number];

/** Touch-Kasse: Artikel antippen, Zahlart wählen, fertig. */
export function TillRegister({
  sessionId,
  products,
}: {
  sessionId: string;
  products: Product[];
}) {
  const [state, action, pending] = useActionState<TillState, FormData>(
    saveTill,
    {},
  );
  // Nach jedem Verkauf startet der Warenkorb neu (neuer Schlüssel).
  return (
    <Cart
      key={state.done ?? "start"}
      sessionId={sessionId}
      products={products}
      state={state}
      action={action}
      pending={pending}
    />
  );
}

function Cart({
  sessionId,
  products,
  state,
  action,
  pending,
}: {
  sessionId: string;
  products: Product[];
  state: TillState;
  action: (data: FormData) => void;
  pending: boolean;
}) {
  const [key] = useState(() => crypto.randomUUID());
  const [cart, setCart] = useState<Record<string, number>>({});
  const [given, setGiven] = useState("");
  const byId = new Map(products.map((p) => [p.id, p]));
  const lines = Object.entries(cart).filter(([, q]) => q > 0);
  const total = lines.reduce(
    (sum, [id, q]) => sum + q * (byId.get(id)?.priceCents ?? 0),
    0,
  );
  const givenCents = parseEuro(given);
  const change = givenCents !== null ? givenCents - total : null;
  const add = (id: string, delta: number) =>
    setCart((c) => {
      const max = byId.get(id)?.onHand ?? 0;
      const next = Math.min(max, Math.max(0, (c[id] ?? 0) + delta));
      return { ...c, [id]: next };
    });
  const categories = [...new Set(products.map((p) => p.category))];

  return (
    <div className="till-register">
      <div className="till-products">
        {products.length === 0 && (
          <p className="muted">
            Es gibt noch keine Artikel mit Verkaufspreis. Die Lagerverwaltung
            trägt den Verkaufspreis beim Artikel ein.
          </p>
        )}
        {categories.map((category) => (
          <section key={category} className="till-category">
            <h3>{category}</h3>
            <div className="till-grid">
              {products
                .filter((p) => p.category === category)
                .map((p) => {
                  const inCart = cart[p.id] ?? 0;
                  const left = p.onHand - inCart;
                  return (
                    <button
                      key={p.id}
                      type="button"
                      className={"till-tile" + (inCart ? " is-picked" : "")}
                      disabled={left <= 0}
                      onClick={() => add(p.id, 1)}
                    >
                      <strong>{p.name}</strong>
                      <span className="till-price">{euro(p.priceCents)}</span>
                      <small>
                        {p.onHand > 0
                          ? `noch ${left} ${p.unit}`
                          : "nicht auf Lager"}
                      </small>
                      {inCart > 0 && (
                        <span className="till-count" aria-label={`${inCart} im Warenkorb`}>
                          {inCart}
                        </span>
                      )}
                    </button>
                  );
                })}
            </div>
          </section>
        ))}
      </div>

      {lines.length > 0 && (
        <a href="#warenkorb" className="till-jump">
          <span>
            {lines.reduce((n, [, q]) => n + q, 0)} Artikel · {euro(total)}
          </span>
          <strong>Zum Bezahlen ↓</strong>
        </a>
      )}
      <form
        action={action}
        id="warenkorb"
        className="till-cart panel padded stack"
      >
        <input type="hidden" name="operation" value="sell" />
        <input type="hidden" name="sessionId" value={sessionId} />
        <input type="hidden" name="idempotencyKey" value={key} />
        <h2>Warenkorb</h2>
        {lines.length === 0 ? (
          <p className="muted">Artikel links antippen.</p>
        ) : (
          <ul className="till-lines">
            {lines.map(([id, q]) => {
              const p = byId.get(id)!;
              return (
                <li key={id}>
                  <input type="hidden" name={`line:${id}`} value={q} />
                  <span>
                    <strong>{p.name}</strong>
                    <small>
                      {q} × {euro(p.priceCents)} = {euro(q * p.priceCents)}
                    </small>
                  </span>
                  <span className="till-steppers">
                    <button
                      type="button"
                      onClick={() => add(id, -1)}
                      aria-label={`${p.name}: eins weniger`}
                    >
                      {q === 1 ? <Trash2 size={18} /> : <Minus size={18} />}
                    </button>
                    <button
                      type="button"
                      onClick={() => add(id, 1)}
                      disabled={q >= p.onHand}
                      aria-label={`${p.name}: eins mehr`}
                    >
                      <Plus size={18} />
                    </button>
                  </span>
                </li>
              );
            })}
          </ul>
        )}
        <div className="till-total">
          <span>Summe</span>
          <strong>{euro(total)}</strong>
        </div>
        <label>
          Gegeben bei Barzahlung (freiwillig)
          <input
            name="given"
            inputMode="decimal"
            maxLength={12}
            value={given}
            onChange={(e) => setGiven(e.target.value)}
            placeholder="z. B. 20"
          />
        </label>
        <div className="till-notes">
          {notes
            .filter((n) => n >= total && total > 0)
            .slice(0, 3)
            .map((n) => (
              <button
                key={n}
                type="button"
                onClick={() => setGiven(String(n / 100))}
              >
                {euro(n)}
              </button>
            ))}
        </div>
        {change !== null && total > 0 && (
          <p className={"till-change" + (change < 0 ? " is-short" : "")}>
            {change < 0
              ? `Es fehlen ${euro(-change)}`
              : `Rückgeld: ${euro(change)}`}
          </p>
        )}
        {state.error && (
          <p role="alert" className="feedback error">
            {state.error}
          </p>
        )}
        {state.success && lines.length === 0 && (
          <p role="status" className="feedback success">
            {state.success}
          </p>
        )}
        <div className="till-pay">
          <button
            type="submit"
            name="payment"
            value="CASH"
            className="till-pay-main"
            disabled={pending || lines.length === 0}
          >
            {pending ? "Wird gebucht …" : `Bar kassieren · ${euro(total)}`}
          </button>
          <button
            type="submit"
            name="payment"
            value="CARD"
            disabled={pending || lines.length === 0}
          >
            Karte
          </button>
          <button
            type="submit"
            name="payment"
            value="OTHER"
            disabled={pending || lines.length === 0}
          >
            Sonstiges
          </button>
        </div>
        {lines.length > 0 && (
          <button
            type="button"
            className="till-clear"
            onClick={() => {
              setCart({});
              setGiven("");
            }}
          >
            Warenkorb leeren
          </button>
        )}
      </form>
    </div>
  );
}
