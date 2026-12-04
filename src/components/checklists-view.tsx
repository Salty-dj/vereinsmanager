import Link from "next/link";
import type { checklistOverview } from "@/lib/work";
import { checklistLinesText } from "@/lib/work-input";
import { stampFormat } from "@/components/task-parts";
import { WorkForm } from "@/components/work-form";
import { PhotoInput } from "@/components/photo-input";
import { PhotoStrip } from "@/components/photo-strip";

const MAX_PHOTOS = 3;
type PhotoRef = { id: string; name: string };

function TemplateForm({
  template,
}: {
  template?: {
    id: string;
    title: string;
    archived: boolean;
    items: { title: string; required: boolean }[];
  };
}) {
  return (
    <WorkForm
      operation="template"
      label={template ? "Checkliste speichern" : "Checkliste anlegen"}
      variant={template ? "outline" : "default"}
    >
      <input type="hidden" name="id" value={template?.id ?? ""} />
      <label>
        Name
        <input
          name="title"
          required
          maxLength={120}
          defaultValue={template?.title}
          placeholder="z. B. Halle abschließen"
        />
      </label>
      <label>
        Punkte – einer pro Zeile, Pflichtpunkte mit * am Anfang
        <textarea
          name="items"
          required
          rows={8}
          defaultValue={template ? checklistLinesText(template.items) : ""}
          placeholder={
            "* Licht aus\n* Fenster zu\nKühlschrank aufgefüllt\n* Tür abgeschlossen"
          }
        />
      </label>
      {template && (
        <label className="check-label">
          <input
            type="checkbox"
            name="archived"
            defaultChecked={template.archived}
          />
          Archiviert (wird nicht mehr angeboten)
        </label>
      )}
      {template ? (
        <p className="muted">
          Bereits abgehakte Checklisten bleiben so, wie sie damals waren.
        </p>
      ) : (
        <p className="muted">
          Beispielfotos (z. B. „So soll der Kühlschrank aussehen“) kannst du
          nach dem Anlegen zu jedem Punkt hinzufügen.
        </p>
      )}
    </WorkForm>
  );
}

/** Beispielfotos je Punkt: zeigen, wie es aussehen soll. Freiwillig. */
function TemplatePhotos({
  items,
  photos,
}: {
  items: { id: string; title: string }[];
  photos: Record<string, PhotoRef[]>;
}) {
  return (
    <div className="stack template-photos">
      <h3>Beispielfotos zu den Punkten</h3>
      <p className="muted">
        Freiwillig, bis zu {MAX_PHOTOS} je Punkt. Wer die Checkliste abhakt,
        sieht sie beim Punkt. Änderst du den Text eines Punkts, bleiben seine
        Fotos erhalten; löschst du den Punkt, sind sie weg.
      </p>
      <ul className="template-photo-list">
        {items.map((item) => {
          const list = photos[item.id] ?? [];
          const free = MAX_PHOTOS - list.length;
          return (
            <li key={item.id}>
              <strong>{item.title}</strong>
              {list.length > 0 && (
                <div className="photo-grid is-small">
                  {list.map((photo) => (
                    <figure key={photo.id}>
                      <PhotoStrip
                        photos={[photo]}
                        label={`Beispielfoto zu ${item.title}:`}
                        small
                      />
                      <WorkForm
                        operation="removePhoto"
                        label="Entfernen"
                        compact
                        confirm="Dieses Beispielfoto entfernen?"
                      >
                        <input
                          type="hidden"
                          name="attachmentId"
                          value={photo.id}
                        />
                      </WorkForm>
                    </figure>
                  ))}
                </div>
              )}
              {free > 0 && (
                <WorkForm operation="itemPhotos" label="Fotos speichern">
                  <input type="hidden" name="itemId" value={item.id} />
                  <PhotoInput
                    max={free}
                    label={
                      list.length
                        ? `Weiteres Foto (noch ${free})`
                        : "Foto hinzufügen"
                    }
                  />
                </WorkForm>
              )}
            </li>
          );
        })}
      </ul>
    </div>
  );
}

export function ChecklistsView({
  data,
}: {
  data: Awaited<ReturnType<typeof checklistOverview>>;
}) {
  const active = data.templates.filter((t) => !t.archived);

  return (
    <div className="stack duty-module">
      <header className="page-intro">
        <div>
          <h1>Checklisten</h1>
          <p>
            Damit beim Aufschließen, Abschließen oder Aufräumen nichts vergessen
            wird. Wer was wann abgehakt hat, bleibt gespeichert.
          </p>
        </div>
      </header>

      {data.running.length > 0 && (
        <section className="sheet">
          <h2 className="sheet-head">Angefangen</h2>
          <ul className="rows checklist-rows">
            {data.running.map((run) => {
              const checked = run.results.filter((r) => r.checkedAt).length;
              return (
                <li key={run.id}>
                  <span className="row-date">
                    {stampFormat.format(run.createdAt).slice(0, 6)}
                  </span>
                  <span>
                    <strong>{run.template.title}</strong>
                    <small className="muted">
                      {checked} von {run.results.length} abgehakt
                      {data.club && run.user && ` · ${run.user.name}`}
                    </small>
                  </span>
                  <Link className="return-link" href={`/checklisten/${run.id}`}>
                    Weiter →
                  </Link>
                </li>
              );
            })}
          </ul>
        </section>
      )}

      <section className="panel padded stack">
        <h2>Checkliste starten</h2>
        {active.length === 0 ? (
          <p className="muted">
            {data.club
              ? "Noch keine Checklisten. Lege unten die erste an."
              : "Die Vereinsverwaltung hat noch keine Checklisten angelegt."}
          </p>
        ) : (
          <ul className="start-list">
            {active.map((t) => (
              <li key={t.id}>
                <span>
                  <strong>{t.title}</strong>
                  <small className="muted">
                    {t.items.length} Punkte
                    {t.items.some((i) => i.required) &&
                      `, davon ${t.items.filter((i) => i.required).length} Pflicht`}
                    {t.dutyTypes.length > 0 &&
                      ` · gehört zu ${t.dutyTypes.map((d) => d.name).join(", ")}`}
                  </small>
                </span>
                <WorkForm operation="start" label="Starten" compact>
                  <input type="hidden" name="templateId" value={t.id} />
                </WorkForm>
              </li>
            ))}
          </ul>
        )}
      </section>

      {data.finished.length > 0 && (
        <section className="sheet">
          <h2 className="sheet-head">Zuletzt erledigt</h2>
          <ul className="rows checklist-rows">
            {data.finished.map((run) => {
              const notes = run.results.filter((r) => r.comment).length;
              const open = run.results.filter((r) => !r.checkedAt).length;
              return (
                <li key={run.id}>
                  <span className="row-date">
                    {stampFormat.format(run.completedAt!).slice(0, 6)}
                  </span>
                  <span>
                    <Link href={`/checklisten/${run.id}`}>
                      <strong>{run.template.title}</strong>
                    </Link>
                    <small className="muted">
                      {run.user?.name ?? "Ehemaliges Konto"}
                      {run.shift && ` · Dienst ${run.shift.type.name}`}
                      {open > 0 && ` · ${open} nicht abgehakt`}
                      {notes > 0 &&
                        ` · ${notes} ${notes === 1 ? "Bemerkung" : "Bemerkungen"}`}
                    </small>
                  </span>
                  <span
                    className={
                      "badge" + (open || notes ? " is-open" : " is-done")
                    }
                  >
                    {open || notes ? "Hinweise" : "Alles ok"}
                  </span>
                </li>
              );
            })}
          </ul>
        </section>
      )}

      {data.club && (
        <>
          <section className="panel padded stack" id="vorlagen">
            <h2>Checklisten verwalten</h2>
            <details open={data.templates.length === 0}>
              <summary>Neue Checkliste anlegen</summary>
              <TemplateForm />
            </details>
            {data.templates.map((t) => (
              <details key={t.id} className="stock-item">
                <summary>
                  {t.title}
                  {t.archived && <span className="badge">Archiviert</span>}
                </summary>
                <TemplateForm template={t} />
                <TemplatePhotos items={t.items} photos={data.itemPhotos} />
              </details>
            ))}
          </section>

          {data.dutyTypes.length > 0 && active.length > 0 && (
            <section className="panel padded stack" id="dienste">
              <h2>Checklisten zu Dienstarten</h2>
              <p className="muted">
                Wer für einen Dienst dieser Art eingeteilt ist, bekommt die
                Checkliste auf der Übersicht angeboten.
              </p>
              <ul className="start-list">
                {data.dutyTypes.map((type) => (
                  <li key={type.id}>
                    <WorkForm
                      operation="dutyChecklist"
                      label="Speichern"
                      className="duty-checklist-form"
                    >
                      <input type="hidden" name="typeId" value={type.id} />
                      <label>
                        {type.name}
                        <select
                          name="templateId"
                          defaultValue={type.checklistTemplateId ?? ""}
                        >
                          <option value="">Keine Checkliste</option>
                          {active.map((t) => (
                            <option key={t.id} value={t.id}>
                              {t.title}
                            </option>
                          ))}
                        </select>
                      </label>
                    </WorkForm>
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
