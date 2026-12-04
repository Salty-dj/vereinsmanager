import Link from "next/link";
import type { executionWithPhotos } from "@/lib/work";
import { Button } from "@/components/ui/button";
import { PhotoInput } from "@/components/photo-input";
import { PhotoStrip } from "@/components/photo-strip";
import { stampFormat } from "@/components/task-parts";
import { WorkForm } from "@/components/work-form";

const MAX_PHOTOS = 3;

export function ChecklistRunView({
  run,
  photos,
  examples,
}: NonNullable<Awaited<ReturnType<typeof executionWithPhotos>>>) {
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
                  <PhotoStrip
                    photos={photos[r.id] ?? []}
                    label={`Foto zu ${r.titleSnapshot}:`}
                    small
                  />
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
              {run.results.map((r) => {
                const taken = photos[r.id] ?? [];
                const free = MAX_PHOTOS - taken.length;
                return (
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
                    {examples[r.id] && (
                      <div className="check-example">
                        <small className="muted">So soll es aussehen:</small>
                        <PhotoStrip
                          photos={examples[r.id]}
                          label={`Beispielfoto zu ${r.titleSnapshot}:`}
                          small
                        />
                      </div>
                    )}
                    <details
                      className="check-note"
                      open={!!r.comment || taken.length > 0}
                    >
                      <summary>Bemerkung oder Foto</summary>
                      <input
                        name={`note:${r.id}`}
                        maxLength={500}
                        defaultValue={r.comment}
                        aria-label={`Bemerkung zu ${r.titleSnapshot}`}
                        placeholder="z. B. Glühbirne im Flur kaputt"
                      />
                      <PhotoStrip
                        photos={taken}
                        label={`Foto zu ${r.titleSnapshot}:`}
                        small
                      />
                      {free > 0 && (
                        <PhotoInput
                          name={`photo:${r.id}`}
                          max={free}
                          label={
                            taken.length
                              ? `Weiteres Foto (noch ${free})`
                              : "Foto (freiwillig, bis zu 3)"
                          }
                        />
                      )}
                    </details>
                  </li>
                );
              })}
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
