import Link from "next/link";
import type { InventoryOverview } from "@/lib/stock";
import { StockForm } from "@/components/stock-form";
import { StockTabs } from "@/components/stock-tabs";

const day = new Intl.DateTimeFormat("de-DE", {
  timeZone: "Europe/Berlin",
  day: "2-digit",
  month: "2-digit",
  year: "numeric",
});

export function InventoryView({ data }: { data: InventoryOverview }) {
  const { current } = data;
  return (
    <div className="stack duty-module stock-module">
      <header className="page-intro">
        <div>
          <h1>Inventur</h1>
          <p>
            Zählen, was wirklich da ist. Weicht die Zahl vom Bestand ab, bucht
            die Inventur die Differenz als Korrektur.
          </p>
        </div>
      </header>
      <StockTabs current="/lager/inventur" />

      {data.warehouses.length === 0 || data.products.length === 0 ? (
        <section className="panel padded stack">
          <h2>Erst Lagerort und Artikel anlegen</h2>
          <p>
            Beides legst du unter{" "}
            <Link className="return-link" href="/lager">
              Bestand & Buchen
            </Link>{" "}
            an.
          </p>
        </section>
      ) : (
        <>
          {data.warehouses.length > 1 && (
            <form className="panel padded inventory-pick" method="get">
              <label>
                Welcher Lagerort wird gezählt?
                <select name="ort" defaultValue={current?.id ?? ""} required>
                  <option value="" disabled>
                    Bitte auswählen
                  </option>
                  {data.warehouses.map((w) => (
                    <option key={w.id} value={w.id}>
                      {w.name}
                    </option>
                  ))}
                </select>
              </label>
              <button className="hall-filter">Zähltabelle öffnen</button>
            </form>
          )}

          {current && (
            <section className="sheet">
              <h2 className="sheet-head">Zählen: {current.name}</h2>
              <div className="padded stack">
                <p className="muted">
                  Trage ein, was du zählst. Leere Felder werden nicht gezählt
                  und bleiben wie sie sind. Eine 0 bedeutet: nichts mehr da.
                </p>
                <StockForm
                  operation="inventory"
                  label="Inventur abschließen"
                  variant="default"
                  confirm="Inventur abschließen? Abweichungen werden als Korrektur gebucht."
                >
                  <input type="hidden" name="warehouseId" value={current.id} />
                  <div className="table-scroll">
                    <table className="week-sheet stock-table order-table inventory-table">
                      <thead>
                        <tr>
                          <th scope="col">Artikel</th>
                          <th scope="col" className="num">
                            Laut Buchungen
                          </th>
                          <th scope="col" className="num">
                            Gezählt
                          </th>
                        </tr>
                      </thead>
                      <tbody>
                        {data.products.map((p) => (
                          <tr key={p.id}>
                            <td>
                              <strong>{p.name}</strong>
                              <small className="muted">
                                {p.category} · {p.unit}
                              </small>
                            </td>
                            <td className="num" data-label="Laut Buchungen">
                              {p.expected}
                            </td>
                            <td className="num" data-label="Gezählt">
                              <input
                                className="qty-input"
                                name={`line:${p.id}`}
                                type="number"
                                min={0}
                                max={100000}
                                inputMode="numeric"
                                aria-label={`Gezählt: ${p.name}`}
                              />
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </StockForm>
              </div>
            </section>
          )}
        </>
      )}

      {data.past.length > 0 && (
        <section className="sheet">
          <h2 className="sheet-head">Letzte Inventuren</h2>
          <ul className="rows order-history">
            {data.past.map((inventory) => (
              <li key={inventory.id}>
                <span className="row-date">
                  {day.format(inventory.createdAt)}
                </span>
                <span>
                  <strong>
                    {inventory.warehouse}: {inventory.counted} Artikel gezählt
                  </strong>
                  <small className="muted">
                    {inventory.differences.length === 0
                      ? "Alles stimmte."
                      : inventory.differences
                          .map(
                            (d) =>
                              `${d.product} ${d.difference > 0 ? "+" : "−"}${Math.abs(d.difference)}`,
                          )
                          .join(" · ")}
                    {inventory.author && ` · ${inventory.author}`}
                  </small>
                </span>
                <span
                  className={
                    "badge" + (inventory.differences.length ? " is-open" : "")
                  }
                >
                  {inventory.differences.length
                    ? `${inventory.differences.length} Abweichungen`
                    : "Stimmt"}
                </span>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
