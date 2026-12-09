/** Vereinsname, an dem eigene Mannschaften im Spielplan erkannt werden. */
export const clubName = "TSV Denkendorf";

/** Altersklassen in der Reihenfolge für die Spieldauer-Einstellung. */
export const durationGroups = [
  "Erwachsene",
  "A-Jugend",
  "B-Jugend",
  "C-Jugend",
  "D-Jugend",
  "E-Jugend",
  "F-Jugend",
] as const;
export type DurationGroup = (typeof durationGroups)[number];

/**
 * Reine Spielzeit in Minuten (BWHV 2026/27): Aktive 2×30, A-Jugend 2×30,
 * B- und C-Jugend 2×25, D- und E-Jugend 2×20 (Kinderhandball-Bestimmungen).
 * F-Jugend spielt Spielfeste: hier zählt die Dauer des ganzen Spielfests.
 */
export const defaultDurations: Record<DurationGroup, number> = {
  Erwachsene: 60,
  "A-Jugend": 60,
  "B-Jugend": 50,
  "C-Jugend": 50,
  "D-Jugend": 40,
  "E-Jugend": 40,
  "F-Jugend": 120,
};

/** Halbzeitpause (10 Min. laut BWHV) plus Auszeiten und Unterbrechungen. */
export const defaultSurcharge = 20;

/** Altersklassen, bei denen die Dauer schon alles umfasst (Spielfest). */
export const festivalGroups: readonly DurationGroup[] = ["F-Jugend"];

/** Minuten vom Anwurf bis zum Spielende in der Halle. */
export function matchMinutes(
  group: DurationGroup | null,
  durations: Record<DurationGroup, number>,
  surcharge = defaultSurcharge,
) {
  const play = durations[group ?? "Erwachsene"];
  return group && festivalGroups.includes(group) ? play : play + surcharge;
}

const genders: Record<string, string> = {
  m: "männliche",
  w: "weibliche",
  g: "gemischte",
};

const squash = (value: string) =>
  value.normalize("NFKC").trim().replace(/\s+/g, " ").toLocaleLowerCase("de");

/** Mannschaftsnummer, wenn der Name zum Verein gehört („TSV Denkendorf 2“ → 2). */
export function clubNumber(name: string) {
  const value = squash(name);
  const club = squash(clubName);
  if (value === club) return 1;
  if (!value.startsWith(club + " ")) return null;
  const rest = value.slice(club.length + 1);
  return /^\d{1,2}$/.test(rest) ? Number(rest) : null;
}

/**
 * Leitet aus der Staffel (z. B. „wB-BK-2-NA“) und der Spielpaarung
 * die Vereinsmannschaft ab: „weibliche B-Jugend“, „Männer 2“ usw.
 */
export function classify(league: string, home = "", away = "") {
  const code = league.trim().split("-")[0] ?? "";
  const number = clubNumber(home) ?? clubNumber(away) ?? 1;
  if (code === "M" || code === "F") {
    return {
      label: `${code === "M" ? "Männer" : "Frauen"} ${number}`,
      group: "Erwachsene" as DurationGroup,
    };
  }
  // Seniorenteams, z. B. „M40“ → „Männer Ü40“.
  const senior = code.match(/^([MF])(\d{2})$/);
  if (senior)
    return {
      label: `${senior[1] === "M" ? "Männer" : "Frauen"} Ü${senior[2]}${number > 1 ? ` ${number}` : ""}`,
      group: "Erwachsene" as DurationGroup,
    };
  const youth = code.match(/^([mwg])([A-F])$/);
  if (!youth) return null;
  const group = `${youth[2]}-Jugend` as DurationGroup;
  return {
    label: `${genders[youth[1]]} ${group}${number > 1 ? ` ${number}` : ""}`,
    group,
  };
}
