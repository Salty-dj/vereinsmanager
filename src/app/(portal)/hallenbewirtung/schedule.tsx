"use client";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { syncHallFromBwhv } from "./actions";
import { Notice, TeamOptions, send, useHall, type Choice } from "./editor";

export type MatchRow = {
  id: string;
  day: string;
  start: string;
  end: string;
  teamId: string;
  team: string;
  home: string;
  away: string;
  venue: string;
  number: string | null;
  ownHome: boolean;
  homeGoals: number | null;
  guestGoals: number | null;
};

const germanDay = (value: string) => {
  const date = new Date(`${value}T12:00:00Z`);
  const weekday = new Intl.DateTimeFormat("de-DE", {
    weekday: "short",
    timeZone: "UTC",
  }).format(date);
  return `${weekday.replace(".", "")}, ${value.slice(8)}.${value.slice(5, 7)}.${value.slice(0, 4)}`;
};

/** Übersicht aller importierten Spiele der Saison. */
export function MatchList({
  matches,
  teams,
  today,
  season,
}: {
  matches: MatchRow[];
  teams: Choice[];
  today: string;
  season: string;
}) {
  const { run, pending, message } = useHall();
  const [teamId, setTeamId] = useState("");
  const [when, setWhen] = useState<"all" | "next" | "played">("all");
  const [where, setWhere] = useState<"all" | "home" | "away">("all");
  const shown = matches.filter(
    (match) =>
      (!teamId || match.teamId === teamId) &&
      (when === "all" ||
        (when === "next" ? match.day >= today : match.homeGoals !== null)) &&
      (where === "all" || (where === "home") === match.ownHome),
  );
  const sync = () =>
    run(async () => {
      const result = await syncHallFromBwhv();
      if (!result.ok) throw new Error(result.error);
      const r = result.result;
      return `BWHV: ${r.found} Spiele gefunden, ${r.added} neu übernommen, ${r.updated} aktualisiert (Termine, Hallen, Ergebnisse)${r.teams ? `, ${r.teams} Mannschaften neu angelegt` : ""}${r.skipped ? `, ${r.skipped} übersprungen` : ""}.`;
    });
  const days = [...new Set(shown.map(({ day }) => day))];
  const remove = (ids: string[], question: string) => {
    if (!window.confirm(question)) return;
    run(async () => {
      const result = await send("match", { action: "delete", ids });
      if (!("changed" in result)) throw new Error("Löschen fehlgeschlagen.");
      return `${result.changed} ${result.changed === 1 ? "Spiel" : "Spiele"} gelöscht.`;
    });
  };
  return (
    <details className="panel padded">
      <summary>
        Spielplan {season} ({matches.length}{" "}
        {matches.length === 1 ? "Spiel" : "Spiele"})
      </summary>
      <div className="stack">
        <div className="hall-sync">
          <Button type="button" disabled={pending} onClick={sync}>
            {pending
              ? "Wird geladen …"
              : "Spiele und Ergebnisse vom BWHV holen"}
          </Button>
          <p className="muted">
            Lädt alle Spiele des TSV Denkendorf (Vereinsnummer 845) von
            bwhv.org: neue Spiele, auch auswärts, Terminänderungen und
            Ergebnisse. Das passiert auch automatisch einmal am Tag, wenn
            jemand die Hallenbewirtung öffnet.
          </p>
        </div>
        {matches.length === 0 ? (
          <p className="muted">
            Noch keine Spiele importiert. Nutze „Saisonplanung – Spielplan
            importieren“.
          </p>
        ) : (
          <>
            <div className="form-grid">
              <label>
                Mannschaft
                <select
                  value={teamId}
                  onChange={(e) => setTeamId(e.target.value)}
                >
                  <option value="">Alle Mannschaften</option>
                  <TeamOptions options={teams} />
                </select>
              </label>
              <label>
                Zeitraum
                <select
                  value={when}
                  onChange={(e) => setWhen(e.target.value as typeof when)}
                >
                  <option value="all">Alle Spiele</option>
                  <option value="next">Nur kommende Spiele</option>
                  <option value="played">Nur Spiele mit Ergebnis</option>
                </select>
              </label>
              <label>
                Ort
                <select
                  value={where}
                  onChange={(e) => setWhere(e.target.value as typeof where)}
                >
                  <option value="all">Heim und auswärts</option>
                  <option value="home">In unserer Halle</option>
                  <option value="away">Auswärts</option>
                </select>
              </label>
            </div>
            <p className="muted">
              {shown.length} von {matches.length} Spielen angezeigt. Änderungen
              hier wirken sich nur auf neu berechnete Dienstpläne aus.
            </p>
            {days.map((day) => (
              <div key={day} className="hall-day">
                <strong>{germanDay(day)}</strong>
                {shown
                  .filter((match) => match.day === day)
                  .map((match) => (
                    <div key={match.id} className="hall-match">
                      <span>
                        {match.start}–{match.end} Uhr · {match.team} ·{" "}
                        {match.home} – {match.away}
                        {match.homeGoals !== null &&
                          match.guestGoals !== null && (
                            <strong className="hall-score">
                              {" "}
                              {match.homeGoals}:{match.guestGoals}
                            </strong>
                          )}{" "}
                        · Halle {match.venue}
                        {!match.ownHome && " (auswärts)"}
                        {match.number ? ` · Nr. ${match.number}` : ""}
                      </span>
                      <span className="hall-match-actions">
                        <label className="check-label">
                          <input
                            type="checkbox"
                            checked={match.ownHome}
                            disabled={pending}
                            onChange={(e) =>
                              run(async () => {
                                await send("match", {
                                  action: "home",
                                  id: match.id,
                                  ownHome: e.target.checked,
                                });
                                return "Gespeichert.";
                              })
                            }
                          />{" "}
                          Bewirtung nötig
                        </label>
                        <Button
                          type="button"
                          variant="outline"
                          disabled={pending}
                          onClick={() =>
                            remove(
                              [match.id],
                              `Spiel ${match.home} – ${match.away} am ${germanDay(day)} löschen?`,
                            )
                          }
                        >
                          Löschen
                        </Button>
                      </span>
                    </div>
                  ))}
              </div>
            ))}
            {shown.length > 1 && (
              <Button
                type="button"
                variant="outline"
                disabled={pending}
                onClick={() =>
                  remove(
                    shown.map(({ id }) => id),
                    `Alle ${shown.length} angezeigten Spiele löschen? Das lässt sich nicht rückgängig machen.`,
                  )
                }
              >
                Alle angezeigten Spiele löschen
              </Button>
            )}
          </>
        )}
        <Notice message={message} />
      </div>
    </details>
  );
}
