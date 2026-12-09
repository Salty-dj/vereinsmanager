import { z } from "zod";

/**
 * Öffentliche Spielplan-Daten des BWHV (handball4all), wie sie auch
 * https://www.bwhv.org/spielbetrieb/ergebnisse/tabellen anzeigt.
 */
const api = "https://spo.handball4all.de/service/if_g_json.php";
/** Organisationsgruppe Baden-Württembergischer Handball-Verband. */
const association = "216";
/** Vereinsnummer TSV Denkendorf. */
export const clubNo = "845";

const text = z
  .string()
  .catch("")
  .transform((value) => value.trim());
const game = z.object({
  gNo: text,
  gDate: text,
  gTime: text,
  gHomeTeam: text,
  gGuestTeam: text,
  gGymnasiumNo: text,
  gGymnasiumName: text,
  gHomeGoals: text,
  gGuestGoals: text,
});
const answer = z.object({
  menu: z.object({
    period: z.object({ selectedID: z.coerce.string() }),
    dt: z.object({ list: z.record(z.string(), z.unknown()).catch({}) }),
  }),
  content: z.object({
    classes: z
      .array(z.object({ gClassSname: text, games: z.array(game).catch([]) }))
      .catch([]),
  }),
});
const search = z.object({
  searchResult: z.object({
    list: z.array(z.object({ no: z.coerce.string(), id: z.coerce.string() })),
  }),
});

export type BwhvGame = {
  number: string;
  league: string;
  date: string;
  time: string;
  home: string;
  away: string;
  venue: string;
  homeGoals: number | null;
  guestGoals: number | null;
};

async function call(params: Record<string, string>) {
  const url = `${api}?${new URLSearchParams({ og: association, ...params })}`;
  const response = await fetch(url, {
    headers: { accept: "application/json" },
    signal: AbortSignal.timeout(20000),
    cache: "no-store",
  });
  if (!response.ok) throw new Error(`BWHV antwortet mit ${response.status}.`);
  const data: unknown = await response.json();
  if (!Array.isArray(data) || !data[0])
    throw new Error("Der BWHV hat keine Daten geliefert.");
  return data[0] as unknown;
}

const goals = (value: string) =>
  /^\d{1,3}$/.test(value) ? Number(value) : null;

/** „05.12.26“ → „2026-12-05“ */
function day(value: string) {
  const match = value.match(/^(\d{2})\.(\d{2})\.(\d{2}|\d{4})$/);
  if (!match) return null;
  const year = match[3].length === 2 ? `20${match[3]}` : match[3];
  return `${year}-${match[2]}-${match[1]}`;
}

export function gamesFrom(data: unknown): BwhvGame[] {
  const parsed = answer.safeParse(data);
  if (!parsed.success) return [];
  return parsed.data.content.classes.flatMap((group) =>
    group.games.flatMap((entry) => {
      const date = day(entry.gDate);
      const time = /^\d{2}:\d{2}$/.test(entry.gTime) ? entry.gTime : null;
      if (!date || !time || !entry.gNo) return [];
      return [
        {
          number: entry.gNo,
          league: group.gClassSname,
          date,
          time,
          home: entry.gHomeTeam,
          away: entry.gGuestTeam,
          venue: entry.gGymnasiumNo || entry.gGymnasiumName,
          homeGoals: goals(entry.gHomeGoals),
          guestGoals: goals(entry.gGuestGoals),
        },
      ];
    }),
  );
}

/** Alle Spiele des Vereins in der laufenden Saison, Woche für Woche. */
export async function fetchClubGames() {
  const found = search.safeParse(await call({ cmd: "cs", cs: clubNo }));
  const club = found.success
    ? found.data.searchResult.list.find(({ no }) => no === clubNo)
    : undefined;
  if (!club) throw new Error("Der Verein wurde beim BWHV nicht gefunden.");
  const first = answer.safeParse(await call({ cmd: "pcu", c: club.id }));
  if (!first.success)
    throw new Error("Der Spielplan des BWHV hat ein unerwartetes Format.");
  const period = first.data.menu.period.selectedID;
  const weeks = Object.keys(first.data.menu.dt.list)
    .filter((week) => /^\d{4}-\d{2}-\d{2}$/.test(week))
    .slice(0, 60);
  const games = new Map<string, BwhvGame>();
  for (let i = 0; i < weeks.length; i += 4) {
    const pages = await Promise.all(
      weeks
        .slice(i, i + 4)
        .map((week) => call({ cmd: "pcu", c: club.id, p: period, do: week })),
    );
    for (const page of pages)
      for (const entry of gamesFrom(page)) games.set(entry.number, entry);
  }
  return [...games.values()].sort((a, b) =>
    (a.date + a.time).localeCompare(b.date + b.time),
  );
}
