import { movementKinds, movementLabels } from "@/lib/stock-input";
import type { StockOverview } from "@/lib/stock";
import { StockForm } from "@/components/stock-form";
import { StockTabs } from "@/components/stock-tabs";
import Link from "next/link";

type Product = StockOverview["products"][number];
type Option = { id: string; name: string };

const money = new Intl.NumberFormat("de-DE", {
  style: "currency",
  currency: "EUR",
});
const when = new Intl.DateTimeFormat("de-DE", {
  timeZone: "Europe/Berlin",
  day: "2-digit",
  month: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
});
const euroValue = (cents: number) => (cents / 100).toFixed(2).replace(".", ",");
const units = [
  "Flasche",
  "Kiste",
  "Stück",
  "Packung",
  "Dose",
  "Becher",
  "kg",
  "Liter",
];

function Select({
  name,
  label,
  options,
  value = "",
  empty,
}: {
  name: string;
  label: string;
  options: Option[];
  value?: string;
  empty?: string;
}) {
  return (
    <label>
      {label}
      <select name={name} defaultValue={value} required={empty === undefined}>
        <option value="" disabled={empty === undefined}>
          {empty ?? "Bitte auswählen"}
        </option>
        {options.map((option) => (
          <option key={option.id} value={option.id}>
            {option.name}
          </option>
        ))}
      </select>
    </label>
  );
}

function ProductForm({
  product,
  suppliers,
}: {
  product?: Product;
  suppliers: Option[];
}) {
  return (
    <StockForm
      operation="product"
      label={product ? "Artikel speichern" : "Artikel anlegen"}
      variant={product ? "outline" : "default"}
    >
      <input type="hidden" name="id" value={product?.id ?? ""} />
      <div className="form-grid">
        <label>
          Name
          <input
            name="name"
            required
            maxLength={120}
            placeholder="z. B. Apfelschorle 0,5 l"
            defaultValue={product?.name}
          />
        </label>
        <label>
          Kategorie
          <input
            name="category"
            required
            maxLength={120}
            list="stock-categories"
            placeholder="z. B. Getränke"
            defaultValue={product?.category.name}
          />
        </label>
        <label>
          Einheit
          <input
            name="unit"
            required
            maxLength={30}
            list="stock-units"
            placeholder="z. B. Flasche"
            defaultValue={product?.unit}
          />
        </label>
        <label>
          Mindestbestand
          <input
            name="minimumStock"
            type="number"
            min={0}
            max={100000}
            required
            inputMode="numeric"
            defaultValue={product?.minimumStock ?? 0}
          />
        </label>
        <label>
          Einkaufspreis in €
          <input
            name="purchasePrice"
            required
            inputMode="decimal"
            placeholder="0,00"
            defaultValue={product ? euroValue(product.purchasePriceCents) : ""}
          />
        </label>
        <label>
          Verkaufspreis in €
          <input
            name="salePrice"
            required
            inputMode="decimal"
            placeholder="0,00"
            defaultValue={product ? euroValue(product.salePriceCents) : ""}
          />
        </label>
        <Select
          name="supplierId"
          label="Lieferant"
          options={suppliers}
          value={product?.supplierId ?? ""}
          empty="Kein fester Lieferant"
        />
        <label>
          Artikelnummer
          <input
            name="sku"
            maxLength={40}
            placeholder="wird sonst automatisch vergeben"
            defaultValue={product?.sku}
          />
        </label>
      </div>
      {product ? (
        <label className="check-label">
          <input
            type="checkbox"
            name="archived"
            defaultChecked={product.archived}
          />
          Archiviert (wird nicht mehr gebucht und nicht mehr angezeigt)
        </label>
      ) : null}
    </StockForm>
  );
}

function SupplierForm({
  supplier,
}: {
  supplier?: StockOverview["suppliers"][number];
}) {
  return (
    <StockForm
      operation="supplier"
      label={supplier ? "Lieferant speichern" : "Lieferant anlegen"}
    >
      <input type="hidden" name="id" value={supplier?.id ?? ""} />
      <div className="form-grid">
        <label>
          Name
          <input
            name="name"
            required
            maxLength={120}
            defaultValue={supplier?.name}
          />
        </label>
        <label>
          Telefon
          <input
            name="phone"
            type="tel"
            maxLength={50}
            defaultValue={supplier?.phone ?? ""}
          />
        </label>
        <label>
          E-Mail
          <input
            name="email"
            type="email"
            maxLength={254}
            defaultValue={supplier?.email ?? ""}
          />
        </label>
        <label>
          Adresse
          <input
            name="address"
            maxLength={200}
            defaultValue={supplier?.address ?? ""}
          />
        </label>
      </div>
    </StockForm>
  );
}

function WarehouseForm({ warehouse }: { warehouse?: Option }) {
  return (
    <StockForm
      operation="warehouse"
      label={warehouse ? "Namen speichern" : "Lagerort anlegen"}
    >
      <input type="hidden" name="id" value={warehouse?.id ?? ""} />
      <label>
        Name des Lagerorts
        <input
          name="name"
          required
          maxLength={120}
          placeholder="z. B. Halle Getränkeraum"
          defaultValue={warehouse?.name}
        />
      </label>
    </StockForm>
  );
}

export function StockView({ data }: { data: StockOverview }) {
  const active = data.products.filter((p) => !p.archived);
  const productOptions = active.map((p) => ({
    id: p.id,
    name: `${p.name} (${p.unit})`,
  }));
  const warehouseOptions = data.warehouses.map((w) => ({
    id: w.id,
    name: w.name,
  }));
  const supplierOptions = data.suppliers.map((s) => ({
    id: s.id,
    name: s.name,
  }));
  const ready = data.warehouses.length > 0 && active.length > 0;

  return (
    <div className="stack duty-module stock-module">
      <datalist id="stock-categories">
        {data.categories.map((name) => (
          <option key={name} value={name} />
        ))}
      </datalist>
      <datalist id="stock-units">
        {units.map((name) => (
          <option key={name} value={name} />
        ))}
      </datalist>

      <header className="page-intro">
        <div>
          <h1>Lager & Einkauf</h1>
          <p>
            Der Bestand ergibt sich aus allen Buchungen. Fehler werden nicht
            überschrieben, sondern storniert oder korrigiert.
          </p>
        </div>
      </header>
      <StockTabs current="/lager" />

      <div className="tally stock-tally">
        <div className="tally-cell">
          <span className="field-label">Artikel</span>
          <strong>{data.activeCount}</strong>
          <small>im Sortiment</small>
        </div>
        <div className={"tally-cell" + (data.lowCount ? " is-open" : "")}>
          <span className="field-label">Nachkaufen</span>
          <strong>{data.lowCount}</strong>
          <small>unter Mindestbestand</small>
        </div>
        <div className="tally-cell">
          <span className="field-label">Lagerorte</span>
          <strong>{data.warehouses.length}</strong>
          <small>angelegt</small>
        </div>
        <div className="tally-cell">
          <span className="field-label">Lagerwert</span>
          <strong className="stock-money">
            {money.format(data.valueCents / 100)}
          </strong>
          <small>zum Einkaufspreis</small>
        </div>
      </div>

      {!ready && (
        <section className="panel padded stack">
          <h2>So geht es los</h2>
          <ol className="stock-steps">
            <li className={data.warehouses.length ? "is-done" : ""}>
              Lagerort anlegen, z. B. „Halle Getränkeraum“ (unten bei
              Lagerorte).
            </li>
            <li className={active.length ? "is-done" : ""}>
              Artikel anlegen, z. B. „Apfelschorle 0,5 l“ mit Mindestbestand.
            </li>
            <li>Den vorhandenen Bestand als Zugang buchen.</li>
          </ol>
        </section>
      )}

      {ready && (
        <section className="sheet">
          <h2 className="sheet-head">Bestand</h2>
          <div className="table-scroll">
            <table className="week-sheet stock-table">
              <thead>
                <tr>
                  <th scope="col">Artikel</th>
                  {data.warehouses.map((w) => (
                    <th scope="col" key={w.id} className="num">
                      {w.name}
                    </th>
                  ))}
                  {data.warehouses.length > 1 && (
                    <th scope="col" className="num">
                      Gesamt
                    </th>
                  )}
                  <th scope="col" className="num">
                    Mindestens
                  </th>
                </tr>
              </thead>
              <tbody>
                {active.map((p) => (
                  <tr key={p.id} className={p.low ? "is-low" : undefined}>
                    <td>
                      <strong>{p.name}</strong>
                      <small className="muted">
                        {p.category.name} · {p.unit}
                        {p.low && !p.ordered && (
                          <Link
                            className="badge is-open"
                            href="/lager/bestellungen#neu"
                          >
                            Nachkaufen
                          </Link>
                        )}
                        {p.ordered > 0 && (
                          <span className="badge">{p.ordered} bestellt</span>
                        )}
                      </small>
                    </td>
                    {p.byWarehouse.map((n, i) => (
                      <td key={data.warehouses[i].id} className="num">
                        {n}
                      </td>
                    ))}
                    {data.warehouses.length > 1 && (
                      <td className="num">
                        <strong>{p.total}</strong>
                      </td>
                    )}
                    <td className="num">{p.minimumStock}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {ready && (
        <div className="stock-actions">
          <section className="panel padded stack" id="buchen">
            <h2>Buchen</h2>
            <StockForm
              operation="movement"
              label="Jetzt buchen"
              variant="default"
            >
              <fieldset className="stock-kinds">
                <legend>Was ist passiert?</legend>
                {Object.entries(movementKinds).map(([value, label], i) => (
                  <label className="check-label" key={value}>
                    <input
                      type="radio"
                      name="kind"
                      value={value}
                      defaultChecked={i === 0}
                      required
                    />
                    <span>{label}</span>
                  </label>
                ))}
              </fieldset>
              <div className="form-grid">
                <Select
                  name="productId"
                  label="Artikel"
                  options={productOptions}
                />
                <Select
                  name="warehouseId"
                  label="Lagerort"
                  options={warehouseOptions}
                  value={
                    warehouseOptions.length === 1 ? warehouseOptions[0].id : ""
                  }
                />
                <label>
                  Menge
                  <input
                    name="quantity"
                    type="number"
                    min={1}
                    max={100000}
                    required
                    inputMode="numeric"
                  />
                </label>
                <label>
                  Grund (bei Korrektur Pflicht)
                  <input
                    name="reason"
                    maxLength={200}
                    placeholder="z. B. Lieferung"
                  />
                </label>
              </div>
            </StockForm>
          </section>
          {data.warehouses.length > 1 && (
            <section className="panel padded stack">
              <h2>Umbuchen</h2>
              <p className="muted">
                Ware von einem Lagerort an einen anderen bringen.
              </p>
              <StockForm operation="transfer" label="Umbuchen">
                <Select
                  name="productId"
                  label="Artikel"
                  options={productOptions}
                />
                <div className="form-grid">
                  <Select
                    name="fromId"
                    label="Von"
                    options={warehouseOptions}
                  />
                  <Select name="toId" label="Nach" options={warehouseOptions} />
                </div>
                <div className="form-grid">
                  <label>
                    Menge
                    <input
                      name="quantity"
                      type="number"
                      min={1}
                      max={100000}
                      required
                      inputMode="numeric"
                    />
                  </label>
                  <label>
                    Grund (freiwillig)
                    <input name="reason" maxLength={200} />
                  </label>
                </div>
              </StockForm>
            </section>
          )}
        </div>
      )}

      {data.movements.length > 0 && (
        <section className="sheet">
          <h2 className="sheet-head">Letzte Buchungen</h2>
          <div className="table-scroll">
            <table className="week-sheet stock-table stock-history">
              <thead>
                <tr>
                  <th scope="col">Wann</th>
                  <th scope="col">Was</th>
                  <th scope="col" className="num">
                    Menge
                  </th>
                  <th scope="col">Grund</th>
                  <th scope="col">
                    <span className="sr-only">Stornieren</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {data.movements.map((m) => (
                  <tr
                    key={m.id}
                    className={m.reversed ? "is-reversed" : undefined}
                  >
                    <td className="nowrap">
                      {when.format(m.createdAt)}
                      {m.author && <small className="muted">{m.author}</small>}
                    </td>
                    <td>
                      <strong>{m.product}</strong>
                      <small className="muted">
                        {movementLabels[m.type]} · {m.warehouse}
                      </small>
                    </td>
                    <td
                      className={
                        "num " + (m.quantity > 0 ? "qty-in" : "qty-out")
                      }
                    >
                      {m.quantity > 0 ? "+" : "−"}
                      {Math.abs(m.quantity)}
                    </td>
                    <td>{m.reason}</td>
                    <td className="stock-undo">
                      {m.reversed ? (
                        <span className="badge">Storniert</span>
                      ) : m.reversible ? (
                        <StockForm
                          operation="reverse"
                          label="Stornieren"
                          compact
                          confirm={`Buchung „${m.product}: ${m.quantity > 0 ? "+" : "−"}${Math.abs(m.quantity)}“ wirklich stornieren? Es wird eine Gegenbuchung angelegt.`}
                        >
                          <input type="hidden" name="movementId" value={m.id} />
                        </StockForm>
                      ) : null}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      <section className="panel padded stack" id="artikel">
        <h2>Artikel</h2>
        <details open={active.length === 0 && data.warehouses.length > 0}>
          <summary>Neuen Artikel anlegen</summary>
          <ProductForm suppliers={supplierOptions} />
        </details>
        {data.products.length === 0 && (
          <p className="muted">Es sind noch keine Artikel angelegt.</p>
        )}
        {data.products.map((p) => (
          <details key={p.id} className="stock-item">
            <summary>
              {p.name}
              <span className="muted">
                {" "}
                · {p.category.name} · EK{" "}
                {money.format(p.purchasePriceCents / 100)} · VK{" "}
                {money.format(p.salePriceCents / 100)}
              </span>
              {p.archived && <span className="badge">Archiviert</span>}
            </summary>
            <ProductForm product={p} suppliers={supplierOptions} />
          </details>
        ))}
      </section>

      <div className="stock-actions">
        <section className="panel padded stack" id="lagerorte">
          <h2>Lagerorte</h2>
          <details open={data.warehouses.length === 0}>
            <summary>Lagerort anlegen</summary>
            <WarehouseForm />
          </details>
          {data.warehouses.map((w) => (
            <details key={w.id}>
              <summary>{w.name}</summary>
              <WarehouseForm warehouse={w} />
            </details>
          ))}
        </section>
        <section className="panel padded stack" id="lieferanten">
          <h2>Lieferanten</h2>
          <details>
            <summary>Lieferant anlegen</summary>
            <SupplierForm />
          </details>
          {data.suppliers.length === 0 && (
            <p className="muted">Noch keine Lieferanten. Das ist freiwillig.</p>
          )}
          {data.suppliers.map((s) => (
            <details key={s.id}>
              <summary>{s.name}</summary>
              <SupplierForm supplier={s} />
            </details>
          ))}
        </section>
      </div>
    </div>
  );
}
