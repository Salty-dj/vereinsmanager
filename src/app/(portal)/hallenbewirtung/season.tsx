"use client";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import type { ImportRow } from "@/lib/hall/import";
import {
  classify,
  defaultDurations,
  defaultSurcharge,
  durationGroups,
  festivalGroups,
  matchMinutes,
  type DurationGroup,
} from "@/lib/hall/league";
import type { Options } from "@/lib/hall/planner";
import {
  parseHallRules,
  previewHallDays,
  previewHallImport,
} from "./actions";
import {
  Notice,
  PersonCheck,
  TeamOptions,
  send,
  useHall,
  type Choice,
} from "./editor";

const template =
  "Datum;Beginn;Ende;Heim;Gast;Halle;Spielnummer;Mannschaft;Heimspiel\n21.11.2026;15:00;16:30;TSV Denkendorf Männer 1;Gastverein;Sporthalle;12345;Männer 1;Ja\n";
const templateUrl =
  "data:text/csv;charset=utf-8," + encodeURIComponent(template);
const blank: ImportRow = {
  date: "",
  time: "",
  end: "",
  home: "",
  away: "",
  venue: "",
  number: "",
  teamLabel: "",
  teamId: "",
  ownHome: true,
  league: "",
};
const durationKey = "tsv-hall-playtimes";
const germanDay = (value: string) => {
  const match = value.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!match) return value;
  const date = new Date(`${value}T12:00:00Z`);
  const weekday = new Intl.DateTimeFormat("de-DE", {
    weekday: "short",
    timeZone: "UTC",
  }).format(date);
  return `${weekday.replace(".", "")}, ${match[3]}.${match[2]}.${match[1]}`;
};
const addMinutes = (time: string, minutes: number) => {
  const match = time.match(/^(\d{2}):(\d{2})$/);
  if (!match) return "";
  const total = (Number(match[1]) * 60 + Number(match[2]) + minutes) % 1440;
  return `${String(Math.floor(total / 60)).padStart(2, "0")}:${String(total % 60).padStart(2, "0")}`;
};

type Durations = Record<DurationGroup, number> & { surcharge: number };
const fallback: Durations = { ...defaultDurations, surcharge: defaultSurcharge };

function useDurations() {
  const [durations, setDurations] = useState<Durations>(() => {
    if (typeof window === "undefined") return fallback;
    try {
      const saved = JSON.parse(localStorage.getItem(durationKey) ?? "{}");
      const merged = { ...fallback };
      for (const key of [...durationGroups, "surcharge"] as const) {
        const value = Number(saved?.[key]);
        if (Number.isInteger(value) && value >= 0 && value <= 600)
          merged[key] = value;
      }
      return merged;
    } catch {
      return fallback;
    }
  });
  const change = (key: DurationGroup | "surcharge", value: number) =>
    setDurations((current) => {
      const next = { ...current, [key]: value };
      try {
        localStorage.setItem(durationKey, JSON.stringify(next));
      } catch {}
      return next;
    });
  return [durations, change] as const;
}

export function ImportSchedule({ teams }: { teams: Choice[] }) {
  const { run, pending, message } = useHall();
  const [rows, setRows] = useState<ImportRow[]>([]);
  const [notes, setNotes] = useState<string[]>([]);
  const [source, setSource] = useState<"file" | "text">("file");
  const [durations, setDuration] = useDurations();
  const update = (index: number, patch: Partial<ImportRow>) =>
    setRows((items) =>
      items.map((row, i) => (i === index ? { ...row, ...patch } : row)),
    );
  const groupOf = (row: ImportRow) => classify(row.league)?.group ?? null;
  const minutesOf = (row: ImportRow) =>
    matchMinutes(groupOf(row), durations, durations.surcharge);
  const endOf = (row: ImportRow) =>
    row.end || addMinutes(row.time, minutesOf(row));
  const groups = durationGroups.filter((group) =>
    rows.some((row) => groupOf(row) === group),
  );
  const known = new Set(teams.map((team) => team.name.toLocaleLowerCase("de")));
  const fresh = [
    ...new Set(
      rows
        .filter((row) => row.teamId.startsWith("new:"))
        .map((row) => row.teamId.slice(4)),
    ),
  ].filter((name) => !known.has(name.toLocaleLowerCase("de")));
  const freshLabels = [
    ...new Set(
      rows
        .map((row) => row.teamLabel)
        .filter(
          (label) => label && !known.has(label.toLocaleLowerCase("de")),
        ),
    ),
  ].sort((a, b) => a.localeCompare(b, "de"));
  const teamName = (id: string) =>
    id.startsWith("new:")
      ? `${id.slice(4)} (neu)`
      : teams.find((team) => team.id === id)?.name;
  const missing = rows.filter((row) => !row.teamId).length;
  return (
    <details className="panel padded">
      <summary>Saisonplanung – Spielplan importieren</summary>
      <form
        className="stack"
        onSubmit={(event) => {
          event.preventDefault();
          const data = new FormData(event.currentTarget);
          run(async () => {
            const result = await previewHallImport(data);
            if ("error" in result) throw new Error(result.error);
            setRows(result.rows);
            setNotes(result.notes);
            return `${result.rows.length} Spiele für die Vorschau geladen.`;
          }, false);
        }}
      >
        <fieldset className="hall-source">
          <legend>Wie möchtest du den Spielplan hinzufügen?</legend>
          <label className="check-label">
            <input
              type="radio"
              name="source"
              checked={source === "file"}
              onChange={() => setSource("file")}
            />{" "}
            Als Datei hochladen (Excel, CSV oder PDF)
          </label>
          <label className="check-label">
            <input
              type="radio"
              name="source"
              checked={source === "text"}
              onChange={() => setSource("text")}
            />{" "}
            Als Text einfügen (kopierte Tabelle)
          </label>
        </fieldset>
        {source === "file" ? (
          <label key="file">
            Datei auswählen: Excel (.xlsx), CSV oder PDF mit Text
            <input name="file" type="file" accept=".xlsx,.csv,.pdf" required />
          </label>
        ) : (
          <label key="text">
            Spielplan hier einfügen (Tabelle mit Überschriften, z. B. aus
            Excel oder dem Hallenspielplan kopiert)
            <textarea
              name="text"
              rows={6}
              required
              maxLength={300000}
              placeholder={
                "Staffel\tNr.\tHalle\tDatum\tZeit\tHeim\tGast\nM-VL-1-BW\t900634\t4009\tSa, 19.09.2026\t20:00\tTSV Denkendorf\tTV Bittenfeld 3"
              }
            />
          </label>
        )}
        <a href={templateUrl} download="spielplan-vorlage.csv">
          CSV-Vorlage herunterladen
        </a>
        <Button type="submit" disabled={pending}>
          Spielplan prüfen
        </Button>
      </form>
      <div className="stack hall-editor">
        {notes.map((note) => (
          <p key={note} className="feedback notice">
            {note}
          </p>
        ))}
        {rows.length > 0 && (
          <>
            <p>
              {rows.length} Spiele erkannt
              {missing > 0 && `, ${missing} ohne Mannschaft`}
              {fresh.length > 0 &&
                `. Neu angelegt werden: ${fresh.join(", ")}`}
              . Bitte Mannschaft, Heimspiel und Halle je Zeile prüfen.
            </p>
            {groups.length > 0 && (
              <fieldset className="hall-durations">
                <legend>Spielzeit je Altersklasse (Minuten)</legend>
                <p className="muted">
                  Reine Spielzeit nach BWHV: Aktive und A-Jugend 2×30, B- und
                  C-Jugend 2×25, D- und E-Jugend 2×20. Für das Spielende kommt
                  der Zuschlag dazu (10 Min. Halbzeitpause plus Auszeiten und
                  Unterbrechungen). Bei der F-Jugend (Spielfest) gilt die
                  Dauer für das ganze Spielfest. Die Werte merkt sich dieses
                  Gerät.
                </p>
                <div className="form-grid">
                  {groups.map((group) => (
                    <label key={group}>
                      {festivalGroups.includes(group)
                        ? `${group}: ganzes Spielfest`
                        : group}
                      <input
                        type="number"
                        min={10}
                        max={600}
                        step={5}
                        value={durations[group]}
                        onChange={(e) => {
                          const value = Math.round(Number(e.target.value));
                          if (value >= 10 && value <= 600)
                            setDuration(group, value);
                        }}
                      />
                    </label>
                  ))}
                  <label>
                    Zuschlag: Halbzeit und Unterbrechungen
                    <input
                      type="number"
                      min={0}
                      max={120}
                      step={5}
                      value={durations.surcharge}
                      onChange={(e) => {
                        const value = Math.round(Number(e.target.value));
                        if (value >= 0 && value <= 120)
                          setDuration("surcharge", value);
                      }}
                    />
                  </label>
                </div>
              </fieldset>
            )}
          </>
        )}
        {rows.map((row, index) => (
          <details key={index}>
            <summary>
              {index + 1}. {germanDay(row.date)} {row.time}
              {row.time && `–${endOf(row)}`} · {row.home || "Heim"} –{" "}
              {row.away || "Gast"} ·{" "}
              {teamName(row.teamId) ?? "Mannschaft zuordnen"}
              {!row.ownHome && " · auswärts"}
            </summary>
            <div className="form-grid">
              {(
                [
                  ["date", "Datum", "date"],
                  ["time", "Spielbeginn", "time"],
                  ["end", "Spielende", "time"],
                  ["home", "Heim", "text"],
                  ["away", "Gast", "text"],
                  ["venue", "Halle", "text"],
                  ["number", "Spielnummer", "text"],
                  ["league", "Staffel / Klasse", "text"],
                ] as const
              ).map(([key, label, type]) => (
                <label key={key}>
                  {label}
                  <input
                    type={type}
                    value={row[key]}
                    onChange={(e) => update(index, { [key]: e.target.value })}
                  />
                  {key === "end" && !row.end && row.time && (
                    <small className="muted">
                      Ohne Eintrag: {endOf(row)} Uhr ({minutesOf(row)} Min. bis Spielende
                      {groupOf(row) ? `, ${groupOf(row)}` : ""})
                    </small>
                  )}
                </label>
              ))}
              <label>
                Vereinsmannschaft
                <select
                  value={row.teamId}
                  onChange={(e) => update(index, { teamId: e.target.value })}
                >
                  <option value="">Bitte zuordnen</option>
                  <TeamOptions options={teams} />
                  {freshLabels.map((label) => (
                    <option key={label} value={`new:${label}`}>
                      Neu anlegen: {label}
                    </option>
                  ))}
                </select>
              </label>
            </div>
            {row.teamLabel && (
              <p className="muted">Mannschaft laut Spielplan: {row.teamLabel}</p>
            )}
            <label className="check-label">
              <input
                type="checkbox"
                checked={row.ownHome}
                onChange={(e) => update(index, { ownHome: e.target.checked })}
              />{" "}
              Spiel in unserer Halle (Bewirtung nötig)
            </label>
            <Button
              type="button"
              variant="outline"
              onClick={() => setRows(rows.filter((_, i) => i !== index))}
            >
              Zeile verwerfen
            </Button>
          </details>
        ))}
        <Button
          type="button"
          variant="outline"
          disabled={rows.length >= 1000}
          onClick={() => setRows([...rows, { ...blank }])}
        >
          Spiel manuell ergänzen
        </Button>
        {rows.length > 0 && (
          <Button
            type="button"
            disabled={pending}
            onClick={() =>
              run(async () => {
                if (missing)
                  throw new Error(
                    `Bitte erst bei ${missing} ${missing === 1 ? "Spiel" : "Spielen"} die Mannschaft zuordnen oder die Zeile verwerfen.`,
                  );
                const result = await send(
                  "import",
                  rows.map((row) => ({ ...row, end: endOf(row) })),
                );
                if (!("inserted" in result))
                  throw new Error("Import fehlgeschlagen.");
                setRows([]);
                setNotes([]);
                return `${result.inserted} Spiele übernommen, ${result.duplicates} bereits vorhandene übersprungen${result.teams ? `, ${result.teams} Mannschaften neu angelegt` : ""}.`;
              })
            }
          >
            Geprüfte Spiele übernehmen
          </Button>
        )}
        <Notice message={message} />
      </div>
    </details>
  );
}


const shiftParameters = [
  ["before", "Wie viele Minuten vor dem 1. Spiel beginnt der 1. Dienst?", 0, 720],
  ["after", "Wie viele Minuten nach dem letzten Spiel bleibt der letzte Dienst?", 0, 720],
  ["duration", "Wie lange dauert ein Dienst (Minuten)?", 15, 720],
  ["people", "Wie viele Personen braucht ein Dienst?", 1, 100],
] as const;
type ShiftParameters = Record<(typeof shiftParameters)[number][0], number>;
type HallDay = {
  day: string;
  planned: boolean;
  halls: { venue: string; start: string; end: string; games: number }[];
};
type DayChoice = { merge: boolean; cakes: number; extra: string[] };
const wallToMinutes = (value: string) =>
  Date.UTC(
    +value.slice(0, 4),
    +value.slice(5, 7) - 1,
    +value.slice(8, 10),
    +value.slice(11, 13),
    +value.slice(14, 16),
  ) / 60000;
const minutesToWall = (value: number) =>
  new Date(value * 60000).toISOString().slice(0, 16);
/** Schichten wie bei der Berechnung auf dem Server (Wanduhrzeit). */
function dayShifts(day: HallDay, choice: DayChoice, p: ShiftParameters) {
  const groups =
    choice.merge && day.halls.length > 1
      ? [day.halls]
      : day.halls.map((hall) => [hall]);
  return groups.map((halls) => {
    const start =
      Math.min(...halls.map((hall) => wallToMinutes(hall.start))) - p.before;
    const end =
      Math.max(...halls.map((hall) => wallToMinutes(hall.end))) + p.after;
    const shifts: { start: string; end: string }[] = [];
    if (p.duration >= 15 && end > start && end - start <= 36 * 60)
      for (let at = start; at < end; at += p.duration)
        shifts.push({
          start: minutesToWall(at),
          end: minutesToWall(Math.min(at + p.duration, end)),
        });
    // Kurzer Rest: an den vorherigen Dienst anhängen (wie auf dem Server).
    const last = shifts.at(-1);
    if (
      shifts.length > 1 &&
      last &&
      wallToMinutes(last.end) - wallToMinutes(last.start) < p.duration / 2
    ) {
      shifts.pop();
      shifts[shifts.length - 1].end = last.end;
    }
    return { venue: halls.map((hall) => hall.venue).join(" + "), shifts };
  });
}

const parameters = [
  ["matchBefore", "Sperrzeit vor eigenem Spiel in Minuten", 60, 0, 720],
  ["matchAfter", "Sperrzeit nach eigenem Spiel in Minuten", 30, 0, 720],
  [
    "travel",
    "Zusätzliche Fahrt-/Pufferzeit je Weg bei Auswärtsspielen",
    60,
    0,
    720,
  ],
  ["pause", "Mindestpause zwischen Diensten in Minuten", 30, 0, 720],
  ["max", "Maximale Dienste je Mannschaft im Zeitraum", 20, 1, 500],
] as const;
const rulesLabel = {
  noMatchDay: "Kein Dienst am eigenen Spieltag",
  notBefore: "Beginn nicht vor Uhrzeit",
  notAfter: "Ende nicht nach Uhrzeit",
  weekday: "Nur an diesem Wochentag",
};
const weekdays = [
  "Sonntag",
  "Montag",
  "Dienstag",
  "Mittwoch",
  "Donnerstag",
  "Freitag",
  "Samstag",
];
const asTime = (value: number) =>
  `${String(Math.floor(value / 60)).padStart(2, "0")}:${String(value % 60).padStart(2, "0")}`;

export function SeasonPlanner({
  teams,
  members,
  from,
  to,
}: {
  teams: Choice[];
  members: Choice[];
  from: string;
  to: string;
}) {
  const { run, pending, message } = useHall();
  const [blocks, setBlocks] = useState<Options["blocks"]>([]);
  const [blockedMemberIds, setBlocked] = useState<string[]>([]);
  const [rules, setRules] = useState<Options["rules"]>([]);
  const [text, setText] = useState("");
  const [unmatched, setUnmatched] = useState<string[]>([]);
  const [shiftValues, setShiftValues] = useState<ShiftParameters>({
    before: 60,
    after: 30,
    duration: 150,
    people: 3,
  });
  const [days, setDays] = useState<HallDay[] | null>(null);
  const [choices, setChoices] = useState<Record<string, DayChoice>>({});
  const [range, setRange] = useState({ from, to });
  const choose = (day: string, patch: Partial<DayChoice>) =>
    setChoices((all) => ({ ...all, [day]: { ...all[day], ...patch } }));
  const loadDays = () =>
    run(async () => {
      const result = await previewHallDays(range.from, range.to);
      if ("error" in result) throw new Error(result.error);
      setDays(result.days);
      setChoices(
        Object.fromEntries(
          result.days.map((day) => [
            day.day,
            choices[day.day] ?? {
              merge: day.halls.length > 1,
              cakes: 0,
              extra: [],
            },
          ]),
        ),
      );
      return result.days.length
        ? `${result.days.length} Heimspieltage gefunden. Bitte je Spieltag auswählen.`
        : "Keine Heimspiele im Zeitraum. Bitte erst den Spielplan importieren.";
    }, false);
  const editRule = (i: number, patch: Partial<Options["rules"][number]>) =>
    setRules(rules.map((rule, j) => (i === j ? { ...rule, ...patch } : rule)));
  const editBlock = (i: number, patch: Partial<Options["blocks"][number]>) =>
    setBlocks(
      blocks.map((block, j) => (i === j ? { ...block, ...patch } : block)),
    );
  return (
    <details className="panel padded">
      <summary>Dienstplan automatisch generieren</summary>
      <form
        className="stack"
        onSubmit={(event) => {
          event.preventDefault();
          const form = new FormData(event.currentTarget);
          const numbers = Object.fromEntries(
            parameters.map(([key]) => [key, Number(form.get(key))]),
          );
          const targets = Object.fromEntries(
            teams.flatMap(({ id }) =>
              form.get(`target-${id}`) === ""
                ? []
                : [[id, Number(form.get(`target-${id}`))]],
            ),
          );
          if (!days) {
            loadDays();
            return;
          }
          run(async () => {
            const result = await send("generate", {
              ...numbers,
              ...shiftValues,
              days: days.map(({ day }) => ({
                day,
                merge: choices[day]?.merge ?? false,
                cakes: choices[day]?.cakes ?? 0,
                extra: choices[day]?.extra ?? [],
              })),
              from: form.get("from"),
              to: form.get("to"),
              teamIds: form.getAll("allowed"),
              excluded: form.getAll("excluded"),
              targets,
              blocks,
              rules,
              blockedMemberIds,
            });
            if (!("assigned" in result))
              throw new Error("Planung fehlgeschlagen.");
            return `${result.created} neue Entwürfe, ${result.assigned} Schichten zugeordnet, ${result.unassigned} Schichten weiterhin offen.${result.cakes.created ? ` ${result.cakes.created} Kuchen angelegt, ${result.cakes.assigned} Mannschaften zugeteilt.` : ""}${result.skipped ? ` ${result.skipped} Spieltage wegen bestehender Hallenbelegung übersprungen.` : ""}`;
          });
        }}
      >
        <p>
          Die Planung erstellt Entwürfe und füllt offene, ungesperrte Schichten.
          Fest eingeplante Dienste bleiben bestehen.
        </p>
        <div className="form-grid">
          <label>
            Zeitraum von
            <input
              name="from"
              type="date"
              value={range.from}
              onChange={(e) => {
                setRange({ ...range, from: e.target.value });
                setDays(null);
              }}
              required
            />
          </label>
          <label>
            Zeitraum bis
            <input
              name="to"
              type="date"
              value={range.to}
              onChange={(e) => {
                setRange({ ...range, to: e.target.value });
                setDays(null);
              }}
              required
            />
          </label>
          {shiftParameters.map(([key, label, min, max]) => (
            <label key={key}>
              {label}
              <input
                type="number"
                min={min}
                max={max}
                required
                value={shiftValues[key]}
                onChange={(e) =>
                  setShiftValues({
                    ...shiftValues,
                    [key]: Math.round(Number(e.target.value)),
                  })
                }
              />
            </label>
          ))}
        </div>
        <fieldset className="stack hall-days">
          <legend>Spieltage</legend>
          {!days ? (
            <>
              <p className="muted">
                Lade die Heimspieltage im Zeitraum. Danach legst du für jeden
                Spieltag fest: beide Hallen gemeinsam, Kuchen und welche Dienste
                eine Person mehr brauchen.
              </p>
              <Button
                type="button"
                variant="outline"
                disabled={pending}
                onClick={loadDays}
              >
                Spieltage laden
              </Button>
            </>
          ) : days.length === 0 ? (
            <p className="muted">Keine Heimspiele im gewählten Zeitraum.</p>
          ) : (
            days.map((day) => {
              const choice = choices[day.day] ?? {
                merge: false,
                cakes: 0,
                extra: [],
              };
              return (
                <div key={day.day} className="hall-day">
                  <strong>{germanDay(day.day)}</strong>
                  {day.halls.map((hall) => (
                    <p key={hall.venue} className="muted">
                      Halle {hall.venue}: {hall.games}{" "}
                      {hall.games === 1 ? "Spiel" : "Spiele"},{" "}
                      {hall.start.slice(11)}–{hall.end.slice(11)} Uhr
                    </p>
                  ))}
                  {day.planned && (
                    <p className="feedback notice">
                      Für diesen Tag gibt es schon einen Plan. Es werden nur
                      offene Dienste gefüllt und fehlende Kuchen ergänzt.
                    </p>
                  )}
                  {day.halls.length > 1 && (
                    <label className="check-label">
                      <input
                        type="checkbox"
                        checked={choice.merge}
                        disabled={day.planned}
                        onChange={(e) =>
                          choose(day.day, { merge: e.target.checked, extra: [] })
                        }
                      />{" "}
                      Spieltag in beiden Hallen (eine gemeinsame Bewirtung)
                    </label>
                  )}
                  <label className="check-label">
                    <input
                      type="checkbox"
                      checked={choice.cakes > 0}
                      onChange={(e) =>
                        choose(day.day, { cakes: e.target.checked ? 4 : 0 })
                      }
                    />{" "}
                    Brauchen wir Kuchen an diesem Spieltag?
                  </label>
                  {choice.cakes > 0 && (
                    <label>
                      Wie viele Kuchen?
                      <input
                        type="number"
                        min={1}
                        max={30}
                        value={choice.cakes}
                        onChange={(e) => {
                          const value = Math.round(Number(e.target.value));
                          if (value >= 1 && value <= 30)
                            choose(day.day, { cakes: value });
                        }}
                      />
                    </label>
                  )}
                  {!day.planned &&
                    dayShifts(day, choice, shiftValues).map((group) => (
                      <div key={group.venue} className="stack">
                        <span>
                          Dienste {group.venue}: Wird bei einem Dienst eine
                          weitere Person gebraucht?
                        </span>
                        {group.shifts.map((shift) => (
                          <label key={shift.start} className="check-label">
                            <input
                              type="checkbox"
                              checked={choice.extra.includes(shift.start)}
                              onChange={(e) =>
                                choose(day.day, {
                                  extra: e.target.checked
                                    ? [...choice.extra, shift.start]
                                    : choice.extra.filter(
                                        (start) => start !== shift.start,
                                      ),
                                })
                              }
                            />{" "}
                            {shift.start.slice(11)}–{shift.end.slice(11)} Uhr: eine
                            weitere Person ({shiftValues.people + 1} statt{" "}
                            {shiftValues.people})
                          </label>
                        ))}
                      </div>
                    ))}
                </div>
              );
            })
          )}
        </fieldset>
        <div className="form-grid">
          {parameters.map(([key, label, value, min, max]) => (
            <label key={key}>
              {label}
              <input
                type="number"
                name={key}
                defaultValue={value}
                min={min}
                max={max}
                required
              />
            </label>
          ))}
        </div>
        <fieldset className="stack">
          <legend>Mannschaften und Wunschzahl</legend>
          {teams.map(({ id, name }) => (
            <div key={id} className="hall-team-row">
              <strong>{name}</strong>
              <label className="check-label">
                <input
                  type="checkbox"
                  name="allowed"
                  value={id}
                  defaultChecked
                />{" "}
                Einplanen
              </label>
              <label className="check-label">
                <input type="checkbox" name="excluded" value={id} />{" "}
                Ausschließen
              </label>
              <label>
                Soll-Dienste
                <input name={`target-${id}`} type="number" min={0} max={500} />
              </label>
            </div>
          ))}
        </fieldset>
        <fieldset className="stack">
          <legend>Ausnahmen und Sperren</legend>
          <PersonCheck
            choices={members}
            value={blockedMemberIds}
            onChange={setBlocked}
          >
            Gesperrte Mitglieder
          </PersonCheck>
          {blocks.map((block, index) => (
            <div className="form-grid" key={index}>
              <label>
                Mannschaft
                <select
                  value={block.teamId}
                  onChange={(e) => editBlock(index, { teamId: e.target.value })}
                >
                  <TeamOptions options={teams} />
                </select>
              </label>
              <label>
                Von
                <input
                  type="datetime-local"
                  value={block.start}
                  required
                  onChange={(e) => editBlock(index, { start: e.target.value })}
                />
              </label>
              <label>
                Bis
                <input
                  type="datetime-local"
                  value={block.end}
                  required
                  onChange={(e) => editBlock(index, { end: e.target.value })}
                />
              </label>
              <Button
                type="button"
                variant="outline"
                onClick={() => setBlocks(blocks.filter((_, i) => index !== i))}
              >
                Sperrtermin entfernen
              </Button>
            </div>
          ))}
          <Button
            type="button"
            variant="outline"
            disabled={!teams.length}
            onClick={() =>
              setBlocks([
                ...blocks,
                { teamId: teams[0].id, start: "", end: "" },
              ])
            }
          >
            Sperrtermin hinzufügen
          </Button>
        </fieldset>
        <fieldset className="stack">
          <legend>Zusatzregeln</legend>
          <label>
            Regeln als Text eingeben
            <textarea
              maxLength={3000}
              rows={3}
              value={text}
              onChange={(e) => setText(e.target.value)}
              placeholder="Männer 1 soll möglichst keine Frühdienste machen."
            />
          </label>
          <Button
            type="button"
            variant="outline"
            disabled={pending || !text.trim()}
            onClick={() =>
              run(async () => {
                const result = await parseHallRules(text);
                setRules([...rules, ...result.rules].slice(0, 120));
                setUnmatched(result.unmatched);
                return `${result.rules.length} Regelvorschläge erkannt. Bitte prüfen.`;
              }, false)
            }
          >
            Regelvorschläge aus Text erstellen
          </Button>
          {unmatched.length > 0 && (
            <p className="feedback notice">
              Nicht erkannt: {unmatched.join(" · ")}
            </p>
          )}
          {rules.map((rule, index) => (
            <div className="form-grid" key={index}>
              <label>
                Mannschaft
                <select
                  value={rule.teamId}
                  onChange={(e) => editRule(index, { teamId: e.target.value })}
                >
                  <TeamOptions options={teams} />
                </select>
              </label>
              <label>
                Regel
                <select
                  value={rule.kind}
                  onChange={(e) =>
                    editRule(index, {
                      kind: e.target.value as typeof rule.kind,
                      value: e.target.value === "weekday" ? 6 : 720,
                    })
                  }
                >
                  {Object.entries(rulesLabel).map(([key, label]) => (
                    <option key={key} value={key}>
                      {label}
                    </option>
                  ))}
                </select>
              </label>
              {rule.kind === "weekday" && (
                <label>
                  Wochentag
                  <select
                    value={rule.value}
                    onChange={(e) =>
                      editRule(index, { value: +e.target.value })
                    }
                  >
                    {weekdays.map((day, i) => (
                      <option value={i} key={day}>
                        {day}
                      </option>
                    ))}
                  </select>
                </label>
              )}
              {(rule.kind === "notBefore" || rule.kind === "notAfter") && (
                <label>
                  Uhrzeit
                  <input
                    type="time"
                    required
                    value={asTime(rule.value)}
                    onChange={(e) => {
                      const [h, m] = e.target.value.split(":").map(Number);
                      if (e.target.value)
                        editRule(index, { value: h * 60 + m });
                    }}
                  />
                </label>
              )}
              <label className="check-label">
                <input
                  type="checkbox"
                  checked={rule.hard}
                  onChange={(e) => editRule(index, { hard: e.target.checked })}
                />{" "}
                Verbindlich
              </label>
              <Button
                type="button"
                variant="outline"
                onClick={() => setRules(rules.filter((_, i) => index !== i))}
              >
                Regel entfernen
              </Button>
            </div>
          ))}
          <Button
            type="button"
            variant="outline"
            disabled={!teams.length || rules.length >= 120}
            onClick={() =>
              setRules([
                ...rules,
                {
                  teamId: teams[0].id,
                  kind: "noMatchDay",
                  value: 0,
                  hard: true,
                },
              ])
            }
          >
            Regel manuell hinzufügen
          </Button>
        </fieldset>
        <Button type="submit" disabled={pending || !teams.length}>
          {days ? "Dienstplan als Entwurf berechnen" : "Weiter: Spieltage laden"}
        </Button>
        <Notice message={message} />
      </form>
    </details>
  );
}
