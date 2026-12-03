import Link from "next/link";
import { orderStatusLabels } from "@/lib/stock-input";
import type { PurchasingOverview } from "@/lib/stock";
import { StockForm } from "@/components/stock-form";
import { StockTabs } from "@/components/stock-tabs";

type Data = PurchasingOverview;
type Order = Data["openOrders"][number];
type Product = Data["products"][number];

const money = new Intl.NumberFormat("de-DE", {
  style: "currency",
  currency: "EUR",
});
const day = new Intl.DateTimeFormat("de-DE", {
  timeZone: "Europe/Berlin",
  day: "2-digit",
  month: "2-digit",
  year: "numeric",
});

function QuantityInput({
  name,
  label,
  value,
  max = 100000,
}: {
  name: string;
  label: string;
  value?: number;
  max?: number;
}) {
  return (
    <input
      className="qty-input"
      name={name}
      type="number"
      min={0}
      max={max}
      inputMode="numeric"
      aria-label={label}
      defaultValue={value || ""}
      placeholder="0"
    />
  );
}

function mailto(order: Order) {
  if (!order.supplier.email) return null;
  const lines = order.items.map(
    (i) => `- ${i.quantity} × ${i.product} (${i.unit})`,
  );
  const body = [
    "Hallo,",
    "",
    "wir möchten bestellen:",
    ...lines,
    "",
    "Viele Grüße",
    "TSV Denkendorf Handball",
  ].join("\n");
  return `mailto:${order.supplier.email}?subject=${encodeURIComponent(
    "Bestellung TSV Denkendorf Handball",
  )}&body=${encodeURIComponent(body)}`;
}

function OpenOrder({
  order,
  warehouses,
}: {
  order: Order;
  warehouses: Data["warehouses"];
}) {
  const anyReceived = order.items.some((i) => i.received > 0);
  const mail = mailto(order);
  return (
    <section className="sheet">
      <div className="sheet-head order-head">
        <h3>
          {order.supplier.name}
          <small className="muted">
            bestellt am {day.format(order.createdAt)}
            {order.author && ` von ${order.author}`} ·{" "}
            {money.format(order.valueCents / 100)}
          </small>
        </h3>
        <span
          className={"badge" + (order.status === "PARTIAL" ? " is-open" : "")}
        >
          {orderStatusLabels[order.status]}
        </span>
      </div>
      <div className="padded stack">
        <StockForm
          operation="receive"
          label="Wareneingang buchen"
          variant="default"
        >
          <input type="hidden" name="orderId" value={order.id} />
          <div className="table-scroll">
            <table className="week-sheet stock-table order-table">
              <thead>
                <tr>
                  <th scope="col">Artikel</th>
                  <th scope="col" className="num">
                    Bestellt
                  </th>
                  <th scope="col" className="num">
                    Schon da
                  </th>
                  <th scope="col" className="num">
                    Jetzt geliefert
                  </th>
                </tr>
              </thead>
              <tbody>
                {order.items.map((item) => {
                  const open = Math.max(0, item.quantity - item.received);
                  return (
                    <tr key={item.id}>
                      <td>
                        <strong>{item.product}</strong>
                        <small className="muted">{item.unit}</small>
                      </td>
                      <td className="num" data-label="Bestellt">
                        {item.quantity}
                      </td>
                      <td className="num" data-label="Schon da">
                        {item.received}
                      </td>
                      <td className="num" data-label="Jetzt geliefert">
                        {open > 0 ? (
                          <QuantityInput
                            name={`line:${item.id}`}
                            label={`Jetzt geliefert: ${item.product}`}
                            value={open}
                            max={open}
                          />
                        ) : (
                          <span className="badge">Vollständig</span>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <label className="order-warehouse">
            Eingelagert in
            <select
              name="warehouseId"
              required
              defaultValue={warehouses.length === 1 ? warehouses[0].id : ""}
            >
              <option value="" disabled>
                Bitte auswählen
              </option>
              {warehouses.map((w) => (
                <option key={w.id} value={w.id}>
                  {w.name}
                </option>
              ))}
            </select>
          </label>
          <p className="muted">
            Die Mengen sind mit dem Offenen vorausgefüllt. Fehlt etwas, die Zahl
            einfach ändern. Der Rest bleibt offen.
          </p>
        </StockForm>
        <div className="order-tools">
          {mail && (
            <a className="return-link" href={mail}>
              Bestellung als E-Mail an {order.supplier.name} schreiben
            </a>
          )}
          <StockForm
            operation="closeOrder"
            label={
              anyReceived ? "Rest nicht mehr erwarten" : "Bestellung stornieren"
            }
            compact
            confirm={
              anyReceived
                ? "Die Bestellung abschließen? Was noch fehlt, wird nicht mehr erwartet."
                : "Diese Bestellung wirklich stornieren?"
            }
          >
            <input type="hidden" name="orderId" value={order.id} />
          </StockForm>
        </div>
      </div>
    </section>
  );
}

function ProductRows({
  products,
  prefill,
}: {
  products: Product[];
  prefill: boolean;
}) {
  return (
    <>
      {products.map((p) => (
        <tr key={p.id} className={p.suggestion ? "is-low" : undefined}>
          <td>
            <strong>{p.name}</strong>
            <small className="muted">
              {p.unit} · {money.format(p.purchasePriceCents / 100)}
              {p.ordered > 0 && (
                <span className="badge">{p.ordered} bestellt</span>
              )}
            </small>
          </td>
          <td className="num" data-label="Bestand">
            {p.total}
          </td>
          <td className="num" data-label="Mindestens">
            {p.minimumStock}
          </td>
          <td className="num" data-label="Bestellen">
            <QuantityInput
              name={`line:${p.id}`}
              label={`Menge bestellen: ${p.name}`}
              value={prefill ? p.suggestion : 0}
            />
          </td>
        </tr>
      ))}
    </>
  );
}

function OrderTable({ children }: { children: React.ReactNode }) {
  return (
    <div className="table-scroll">
      <table className="week-sheet stock-table order-table">
        <thead>
          <tr>
            <th scope="col">Artikel</th>
            <th scope="col" className="num">
              Bestand
            </th>
            <th scope="col" className="num">
              Mindestens
            </th>
            <th scope="col" className="num">
              Bestellen
            </th>
          </tr>
        </thead>
        <tbody>{children}</tbody>
      </table>
    </div>
  );
}

function NewOrder({
  supplier,
  products,
}: {
  supplier: Data["suppliers"][number];
  products: Product[];
}) {
  const own = products.filter((p) => p.supplierId === supplier.id);
  const free = products.filter((p) => !p.supplierId);
  const other = products.filter(
    (p) => p.supplierId && p.supplierId !== supplier.id,
  );
  const suggested = [...own, ...free].filter((p) => p.suggestion > 0).length;
  return (
    <details open={suggested > 0}>
      <summary>
        Bei {supplier.name} bestellen
        {suggested > 0 && (
          <span className="badge is-open">
            {suggested} {suggested === 1 ? "Vorschlag" : "Vorschläge"}
          </span>
        )}
      </summary>
      <StockForm operation="order" label="Bestellung anlegen" variant="default">
        <input type="hidden" name="supplierId" value={supplier.id} />
        <OrderTable>
          <ProductRows products={[...own, ...free]} prefill />
        </OrderTable>
        {other.length > 0 && (
          <details>
            <summary>Artikel anderer Lieferanten ({other.length})</summary>
            <OrderTable>
              <ProductRows products={other} prefill={false} />
            </OrderTable>
          </details>
        )}
      </StockForm>
    </details>
  );
}

export function PurchaseView({ data }: { data: Data }) {
  return (
    <div className="stack duty-module stock-module">
      <header className="page-intro">
        <div>
          <h1>Bestellungen</h1>
          <p>
            Bestellen, was fehlt, und die Lieferung einbuchen. Gelieferte Ware
            kommt automatisch in den Bestand.
          </p>
        </div>
      </header>
      <StockTabs current="/lager/bestellungen" />

      {data.suppliers.length === 0 || data.products.length === 0 ? (
        <section className="panel padded stack">
          <h2>Erst Lieferant und Artikel anlegen</h2>
          <p>
            Für eine Bestellung braucht es mindestens einen Lieferanten und
            einen Artikel. Beides legst du unter{" "}
            <Link className="return-link" href="/lager#lieferanten">
              Bestand & Buchen
            </Link>{" "}
            an.
          </p>
        </section>
      ) : (
        <>
          <section className="stack">
            <h2>Offene Bestellungen</h2>
            {data.openOrders.length === 0 && (
              <p className="muted">Gerade ist nichts bestellt.</p>
            )}
            {data.warehouses.length === 0 && data.openOrders.length > 0 && (
              <p className="feedback error">
                Für den Wareneingang bitte zuerst einen Lagerort anlegen.
              </p>
            )}
            {data.openOrders.map((order) => (
              <OpenOrder
                key={order.id}
                order={order}
                warehouses={data.warehouses}
              />
            ))}
          </section>

          <section className="panel padded stack" id="neu">
            <h2>Neue Bestellung</h2>
            <p className="muted">
              Gelb markierte Artikel liegen unter dem Mindestbestand. Die Menge
              ist so vorgeschlagen, dass der doppelte Mindestbestand erreicht
              wird. Bereits bestellte Ware ist schon abgezogen.
            </p>
            {data.suppliers.map((supplier) => (
              <NewOrder
                key={supplier.id}
                supplier={supplier}
                products={data.products}
              />
            ))}
          </section>

          {data.closedOrders.length > 0 && (
            <section className="sheet">
              <h2 className="sheet-head">Abgeschlossene Bestellungen</h2>
              <ul className="rows order-history">
                {data.closedOrders.map((order) => (
                  <li key={order.id}>
                    <span className="row-date">
                      {day.format(order.createdAt)}
                    </span>
                    <span>
                      <strong>{order.supplier.name}</strong>
                      <small className="muted">
                        {order.items
                          .map(
                            (i) => `${i.received}/${i.quantity} ${i.product}`,
                          )
                          .join(" · ")}
                      </small>
                    </span>
                    <span className="badge">
                      {orderStatusLabels[order.status]}
                    </span>
                  </li>
                ))}
              </ul>
            </section>
          )}
        </>
      )}
    </div>
  );
}
