import { expect, test } from "vitest";
import { can } from "../../src/lib/roles";
import {
  readSchedule,
  fixture,
  type ImportRow,
} from "../../src/lib/hall/import";
import {
  schedule,
  splitShifts,
  type Options,
  type Slot,
} from "../../src/lib/hall/planner";
import { proposeRules } from "../../src/lib/hall/rule-text";
import { gamesFrom } from "../../src/lib/hall/bwhv";
import {
  classify,
  defaultDurations,
  matchMinutes,
} from "../../src/lib/hall/league";

const time = (hour: number, day = 12) => new Date(Date.UTC(2027, 0, day, hour));
const slot = (
  id: string,
  hour: number,
  teamId: string | null = null,
): Slot => ({
  id,
  teamId,
  locked: false,
  startsAt: time(hour),
  endsAt: time(hour + 1),
});
const options: Options = {
  from: "2027-01-01",
  to: "2027-01-31",
  before: 60,
  after: 30,
  duration: 150,
  people: 3,
  matchBefore: 30,
  matchAfter: 30,
  travel: 60,
  pause: 30,
  max: 8,
  teamIds: ["a", "b"],
  excluded: [],
  targets: {},
  blockedMemberIds: [],
  blocks: [],
  rules: [],
  days: [],
};

test("hall privileges do not confer permissions for accounts or other modules", () => {
  expect(can(["HALL_CATERING", "MEMBER"], "hall")).toBe(true);
  expect(can(["HALL_CATERING"], "accounts")).toBe(false);
  expect(can(["HALL_CATERING"], "club")).toBe(false);
  expect(can(["TEAM_MANAGER"], "hall")).toBe(false);
  expect(can(["CLUB_ADMIN"], "hall")).toBe(true);
});

test("a short final remainder is added to the previous shift", () => {
  const lengths = (end: Date, duration: number) =>
    splitShifts(time(8), end, duration).map(
      ({ startsAt, endsAt }) => (+endsAt - +startsAt) / 60000,
    );
  // 60 Minuten Rest sind weniger als die halbe Dienstlänge (75).
  expect(lengths(time(14), 150)).toEqual([150, 210]);
  // 20 Minuten Rest, wie 21:30–21:50 Uhr.
  expect(lengths(new Date(+time(13) + 20 * 60000), 150)).toEqual([150, 170]);
  // Ein langer Rest bleibt ein eigener Dienst.
  expect(lengths(time(15), 150)).toEqual([150, 150, 120]);
  // Ein einzelner kurzer Dienst bleibt bestehen.
  expect(lengths(time(9), 150)).toEqual([60]);
});

test("away travel, hard rules, team blocks, minimum rest and maximum are enforced", () => {
  const fixed = [slot("fixed", 8, "b")];
  const matches = [
    { teamId: "a", ownHome: false, startsAt: time(10), endsAt: time(11) },
  ];
  const optionsWithMax = { ...options, max: 1 };
  const result = schedule(
    [slot("first", 9), slot("second", 14)],
    matches,
    optionsWithMax,
    fixed,
  );
  expect(result).toEqual([
    {
      id: "first",
      teamId: null,
      conflict: expect.stringMatching(/Fahr.*Saisonmaximum/),
    },
    { id: "second", teamId: "a", conflict: "" },
  ]);
  const blocked = schedule([slot("early", 13)], [], {
    ...options,
    max: 2,
    blocks: [
      { teamId: "a", start: "2027-01-12T13:00", end: "2027-01-12T17:00" },
    ],
    rules: [{ teamId: "b", kind: "weekday", value: 6, hard: true }],
  });
  expect(blocked[0]).toMatchObject({
    teamId: null,
    conflict: "Sperrtermin · Verbindliche Zusatzregel",
  });
  expect(
    schedule([slot("rest", 9)], [], { ...options, teamIds: ["b"] }, fixed)[0]
      .conflict,
  ).toContain("Mindestpause");
});

test("fixed slots and locked openings are retained and equal teams rotate deterministically", () => {
  const fixed = slot("fixed", 8, "a");
  const slots = [
    fixed,
    { ...slot("lock", 12), locked: true },
    slot("x", 10),
    slot("y", 14),
    slot("z", 16),
  ];
  const plan = schedule(slots, [], options);
  expect(plan.map(({ id, teamId }) => [id, teamId])).toEqual([
    ["x", "b"],
    ["y", "a"],
    ["z", "b"],
  ]);
  expect(schedule([...slots].reverse(), [], options)).toEqual(plan);
});

test("free text proposes editable preferences and rejects invalid optional provider output", async () => {
  const teams = [
    { id: "a", name: "Männer 1" },
    { id: "b", name: "Frauen 1" },
  ];
  const result = await proposeRules(
    "Männer 1 soll möglichst keine Frühdienste machen.\nFrauen 1 darf nicht am selben Tag Dienst machen, an dem sie spielt.",
    teams,
    async () => [{ teamId: "unknown", kind: "weekday", value: 4, hard: true }],
  );
  expect(result.rules).toEqual([
    { teamId: "a", kind: "notBefore", value: 720, hard: false },
    { teamId: "b", kind: "noMatchDay", value: 0, hard: true },
  ]);
});
const csv =
  "Datum;Beginn;Ende;Heim;Gast;Halle;Spielnummer;Mannschaft;Heimspiel\n17.01.2027;15:00;;TSV;Gast;Sporthalle;123;Männer 1;Ja";
function expectFixture(row: ImportRow) {
  expect(row).toMatchObject({
    date: "2027-01-17",
    home: "TSV",
    time: "15:00",
    number: "123",
  });
  const saved = fixture({ ...row, teamId: "a" });
  expect(saved.startsAt.toISOString()).toBe("2027-01-17T14:00:00.000Z");
  expect(saved.endsAt.toISOString()).toBe("2027-01-17T15:30:00.000Z");
}
test("CSV import captures team labels, local times and estimated end", async () => {
  const result = await readSchedule(new File([csv], "spielplan.csv"));
  expectFixture(result.rows[0]);
});
test("XLSX import handles formatted dates and numeric time cells", async () => {
  const { Workbook } = await import("exceljs");
  const workbook = new Workbook();
  const sheet = workbook.addWorksheet("Spiele");
  sheet.addRow(csv.split("\n")[0].split(";"));
  sheet.addRow([
    new Date("2027-01-17T00:00:00Z"),
    0.625,
    "",
    "TSV",
    "Gast",
    "Sporthalle",
    123,
    "Männer 1",
    "Ja",
  ]);
  const bytes = new Uint8Array(await workbook.xlsx.writeBuffer());
  const result = await readSchedule(new File([bytes], "spielplan.xlsx"));
  expectFixture(result.rows[0]);
});
test("PDF with a text layer produces a preview row", async () => {
  const stream =
    "BT /F1 12 Tf 30 700 Td (17.01.2027 15:00; TSV; Gast; Sporthalle; 123) Tj ET";
  const objects = [
    "<< /Type /Catalog /Pages 2 0 R >>",
    "<< /Type /Pages /Kids [3 0 R] /Count 1 >>",
    "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 600 800] /Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R >>",
    "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>",
    `<< /Length ${stream.length} >>\nstream\n${stream}\nendstream`,
  ];
  let pdf = "%PDF-1.4\n";
  const offsets = objects.map((object, i) => {
    const offset = pdf.length;
    pdf += `${i + 1} 0 obj\n${object}\nendobj\n`;
    return offset;
  });
  const xref = pdf.length;
  pdf += `xref\n0 6\n0000000000 65535 f \n${offsets.map((offset) => String(offset).padStart(10, "0") + " 00000 n \n").join("")}trailer\n<< /Root 1 0 R /Size 6 >>\nstartxref\n${xref}\n%%EOF\n`;
  const result = await readSchedule(new File([pdf], "spielplan.pdf"));
  expectFixture(result.rows[0]);
});

test("a pasted hall schedule reads weekday dates, leagues and own halls", async () => {
  const { readScheduleText } = await import("../../src/lib/hall/import");
  const pasted = [
    "Staffel\tNr.\tTL\tHalle\tDatum\tZeit\tHeim\tGast\tKommentar",
    "M-BL-2-NA\t350305\t845\t4009\tSa, 17.04.2027\t16:00\tTSV Denkendorf 2\tSG He-Li 2\t",
    "wB-BK-2-NA\t311594\t845\t4009\tSa, 19.09.2026\t16:00\tTSV Denkendorf\tHSG Owen-Lenn 2\t",
    "gF-3d-NA\t313330\t845\t4010\tSo, 08.11.2026\t12:00\tTSV Heiningen 2\tTSV Denkendorf 2\t",
    "gF-1c-4+1-NA\t313165\t845\t4010\tSo, 08.11.2026\t10:00\tTV Plochingen\tKuGiS\t",
    "F-OL-1-BW\t902652\t845\t4009\tSa, 19.09.2026\t18:00\tTSV Denkendorf\tSF Schwaikheim\t",
    "wD-2BK-3-NA\t312290\t845\t4010\tSo, 04.10.2026\t10:30\tTSV Denkendorf\tSG Aidl-Ehni 2\t",
  ].join("\n");
  const { rows } = readScheduleText(pasted);
  expect(
    rows.map((r) => [r.date, r.time, r.number, r.venue, r.teamLabel, r.ownHome]),
  ).toEqual([
    ["2027-04-17", "16:00", "350305", "4009", "Männer 2", true],
    ["2026-09-19", "16:00", "311594", "4009", "weibliche B-Jugend", true],
    ["2026-11-08", "12:00", "313330", "4010", "gemischte F-Jugend 2", true],
    ["2026-11-08", "10:00", "313165", "4010", "gemischte F-Jugend", true],
    ["2026-09-19", "18:00", "902652", "4009", "Frauen 1", true],
    ["2026-10-04", "10:30", "312290", "4010", "weibliche D-Jugend", true],
  ]);
  expect(rows[0].league).toBe("M-BL-2-NA");
});

test("games away from the club's halls are not catering games", async () => {
  const { readScheduleText } = await import("../../src/lib/hall/import");
  const { rows } = readScheduleText(
    "Staffel;Halle;Datum;Zeit;Heim;Gast\nM-VL-1-BW;4009;19.09.2026;20:00;TSV Denkendorf;TV Bittenfeld 3\nM-VL-1-BW;5120;26.09.2026;18:00;TV Bittenfeld 3;TSV Denkendorf",
  );
  expect(rows.map((r) => [r.teamLabel, r.ownHome])).toEqual([
    ["Männer 1", true],
    ["Männer 1", false],
  ]);
});

test("match end uses BWHV play time plus surcharge, festivals as a whole", () => {
  expect(matchMinutes("Erwachsene", defaultDurations)).toBe(80);
  expect(matchMinutes("B-Jugend", defaultDurations)).toBe(70);
  expect(matchMinutes("D-Jugend", defaultDurations, 15)).toBe(55);
  expect(matchMinutes("F-Jugend", defaultDurations)).toBe(120);
  expect(matchMinutes(null, defaultDurations)).toBe(80);
});

test("BWHV club schedule becomes games with results", () => {
  const page = [
    {
      menu: { period: { selectedID: "142" }, dt: { list: {} } },
      content: {
        classes: [
          {
            gClassSname: "M-VL-1-BW",
            games: [
              {
                gNo: "900712",
                gDate: "05.12.26",
                gTime: "20:00",
                gHomeTeam: "TSV Denkendorf",
                gGuestTeam: "TV Altenstadt",
                gGymnasiumNo: "4009",
                gGymnasiumName: "Sporthalle",
                gHomeGoals: "24",
                gGuestGoals: "24",
              },
              {
                gNo: "900799",
                gDate: "17.04.27",
                gTime: "18:00",
                gHomeTeam: "SG Weinstadt",
                gGuestTeam: "TSV Denkendorf 2",
                gGymnasiumNo: "3002",
                gGymnasiumName: "Halle",
                gHomeGoals: " ",
                gGuestGoals: " ",
              },
              { gNo: "1", gDate: "", gTime: "", gHomeTeam: "spielfrei" },
            ],
          },
        ],
      },
    },
  ][0];
  expect(gamesFrom(page)).toEqual([
    {
      number: "900712",
      league: "M-VL-1-BW",
      date: "2026-12-05",
      time: "20:00",
      home: "TSV Denkendorf",
      away: "TV Altenstadt",
      venue: "4009",
      homeGoals: 24,
      guestGoals: 24,
    },
    {
      number: "900799",
      league: "M-VL-1-BW",
      date: "2027-04-17",
      time: "18:00",
      home: "SG Weinstadt",
      away: "TSV Denkendorf 2",
      venue: "3002",
      homeGoals: null,
      guestGoals: null,
    },
  ]);
  expect(classify("M40-SRM", "TSV Denkendorf", "X")?.label).toBe("Männer Ü40");
});
