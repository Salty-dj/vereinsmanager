"use client";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { updateHallCake } from "./actions";
import { Notice, TeamOptions, useHall, type Choice } from "./editor";

export type CakeRow = {
  id: string;
  position: number;
  revision: number;
  teamId: string | null;
  team: string | null;
  bakerName: string;
};

async function save(input: unknown, done: string) {
  const result = await updateHallCake(input);
  if (!result.ok) throw new Error(result.error);
  return done;
}

function Cake({
  cake,
  teams,
  manager,
  editable,
}: {
  cake: CakeRow;
  teams: Choice[];
  manager: boolean;
  editable: boolean;
}) {
  const { run, pending, message } = useHall();
  const [teamId, setTeamId] = useState(cake.teamId ?? "");
  const [name, setName] = useState(cake.bakerName);
  const [open, setOpen] = useState(false);
  return (
    <li className="hall-cake">
      <span>
        <strong>Kuchen {cake.position}</strong> ·{" "}
        {cake.team ?? "noch keine Mannschaft"} ·{" "}
        {cake.bakerName || <em>Wer backt? noch offen</em>}
      </span>
      {editable && !open && (
        <Button type="button" variant="outline" onClick={() => setOpen(true)}>
          Ändern
        </Button>
      )}
      {editable && open && (
        <form
          className="hall-cake-form"
          onSubmit={(event) => {
            event.preventDefault();
            run(() =>
              save(
                {
                  kind: "save",
                  id: cake.id,
                  revision: cake.revision,
                  bakerName: name,
                  ...(manager ? { teamId: teamId || null } : {}),
                },
                "Kuchen gespeichert.",
              ),
            );
          }}
        >
          {manager && (
            <label>
              Mannschaft
              <select
                value={teamId}
                onChange={(e) => setTeamId(e.target.value)}
              >
                <option value="">Keine</option>
                <TeamOptions options={teams} />
              </select>
            </label>
          )}
          <label>
            Wer backt?
            <input
              value={name}
              maxLength={160}
              onChange={(e) => setName(e.target.value)}
              placeholder="Name"
            />
          </label>
          <Button type="submit" variant="outline" disabled={pending}>
            Speichern
          </Button>
          {manager && (
            <Button
              type="button"
              variant="outline"
              disabled={pending}
              onClick={() =>
                run(() =>
                  save({ kind: "remove", id: cake.id }, "Kuchen entfernt."),
                )
              }
            >
              Entfernen
            </Button>
          )}
          <Notice message={message} />
        </form>
      )}
    </li>
  );
}

/** Spalte „Kuchen“: welche Mannschaft für den Spieltag einen Kuchen backt. */
export function CakeList({
  planId,
  cakes,
  teams,
  manager,
  managedTeams,
}: {
  planId: string;
  cakes: CakeRow[];
  teams: Choice[];
  manager: boolean;
  managedTeams: string[];
}) {
  const { run, pending, message } = useHall();
  if (!cakes.length && !manager) return null;
  return (
    <div className="hall-cakes">
      <h4>Kuchen</h4>
      {cakes.length > 0 ? (
        <ul>
          {cakes.map((cake) => (
            <Cake
              key={`${cake.id}:${cake.revision}`}
              cake={cake}
              teams={teams}
              manager={manager}
              editable={
                manager ||
                (cake.teamId !== null && managedTeams.includes(cake.teamId))
              }
            />
          ))}
        </ul>
      ) : (
        <p className="muted">Für diesen Spieltag sind keine Kuchen geplant.</p>
      )}
      {manager && (
        <Button
          type="button"
          variant="outline"
          disabled={pending}
          onClick={() =>
            run(() => save({ kind: "add", planId }, "Kuchen hinzugefügt."))
          }
        >
          Kuchen hinzufügen
        </Button>
      )}
      <Notice message={message} />
    </div>
  );
}
