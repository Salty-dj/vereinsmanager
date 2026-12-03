import Link from "next/link";
import type { executionDetail } from "@/lib/work";
import { Button } from "@/components/ui/button";
import { stampFormat } from "@/components/task-parts";
import { WorkForm } from "@/components/work-form";

export function ChecklistRunView({
  run,
}: {
  run: NonNullable<Awaited<ReturnType<typeof executionDetail>>>;
}) {
  const finished = !!run.completedAt;
  const checked = run.results.filter((r) => r.checkedAt).length;

  return (
    <div className="stack duty-module">
      <Link className="return-link" href="/checklisten">
        ← Alle Checklisten
      </Link>
      <header className="page-intro">
        <div>
          <h1>{run.template.title}</h1>
          <p>
            {run.shift &&
              `Dienst ${run.shift.type.name}, ${stampFormat.format(run.shift.startsAt)}, ${run.shift.location}. `}
            {finished
              ? `Abgeschlossen am ${stampFormat.format(run.completedAt!)} von ${run.user?.name ?? "einem ehemaligen Konto"}.`
              : `Gestartet von ${run.user?.name ?? "einem ehemaligen Konto"}. ${checked} von ${run.results.length} abgehakt.`}
          </p>
        </div>
      </header>

      {finished ? (
        <section className="sheet">
          <ul className="check-run is-finished">
            {run.results.map((r) => (
              <li
                key={r.id}
                className={r.checkedAt ? "is-checked" : "is-missing"}
              >
                <span className="check-mark" aria-hidden="true">
                  {r.checkedAt ? "✓" : "–"}
                </span>
                <span>
                  <strong>{r.titleSnapshot}</strong>
                  <small className="muted">
                    {r.checkedAt
                      ? `abgehakt ${stampFormat.format(r.checkedAt)}`
                      : "nicht abgehakt"}
                    {r.required && " · Pflicht"}
                  </small>
                  {r.comment && <p className="task-text">{r.comment}</p>}
                </span>
              </li>
            ))}
          </ul>
        </section>
      ) : (
        <WorkForm
          operation="check"
          label="Zwischenspeichern"
          extra={
            <Button type="submit" name="finish" value="1">
              Checkliste abschließen
            </Button>
          }
        >
          <input type="hidden" name="executionId" value={run.id} />
          <section className="sheet">
            <ul className="check-run">
              {run.results.map((r) => (
                <li key={r.id}>
                  <input type="hidden" name={`item:${r.id}`} value="" />
                  <label className="check-item">
                    <input
                      type="checkbox"
                      name={`done:${r.id}`}
                      defaultChecked={!!r.checkedAt}
                    />
                    <span>
                      {r.titleSnapshot}
                      {r.required && (
                        <span className="badge is-open">Pflicht</span>
                      )}
                    </span>
                  </label>
                  <details className="check-note" open={!!r.comment}>
                    <summary>Bemerkung</summary>
                    <input
                      name={`note:${r.id}`}
                      maxLength={500}
                      defaultValue={r.comment}
                      aria-label={`Bemerkung zu ${r.titleSnapshot}`}
                      placeholder="z. B. Glühbirne im Flur kaputt"
                    />
                  </details>
                </li>
              ))}
            </ul>
          </section>
        </WorkForm>
      )}

      {!finished && (
        <WorkForm
          operation="discard"
          label="Checkliste verwerfen"
          compact
          confirm="Diese angefangene Checkliste löschen? Die Häkchen gehen verloren."
        >
          <input type="hidden" name="executionId" value={run.id} />
        </WorkForm>
      )}
      {finished && run.results.some((r) => r.comment || !r.checkedAt) && (
        <p className="muted">
          Ist dabei etwas kaputt gegangen?{" "}
          <Link className="return-link" href="/aufgaben#schaden">
            Schaden melden
          </Link>
        </p>
      )}
    </div>
  );
}
