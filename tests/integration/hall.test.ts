import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, expect, test } from "vitest";
import { db } from "../../src/lib/db";
import {
  changeMatch,
  syncBwhv,
  bwhvSyncDue,
  dailyBwhvSync,
  generateSeason,
  hallWrite,
  importMatches,
  hallPlanScope,
  newPlan,
  publishPlan,
  savePlan,
  saveHallManagers,
  saveHallTaskNames,
  festChangesSchema,
  saveFestChanges,
  saveShiftStaffing,
} from "../../src/lib/hall/service";
import { wallValue, type Options } from "../../src/lib/hall/planner";
import type { ImportRow } from "../../src/lib/hall/import";

if (
  !new URL(
    process.env.DATABASE_URL ?? "postgresql://localhost/invalid",
  ).pathname.endsWith("_test")
)
  throw new Error("Hallenbewirtung benötigt eine getrennte Testdatenbank.");

const key = randomUUID();
let hallId: string,
  helperId: string,
  memberId: string,
  ownTeam: string,
  otherTeam: string;
beforeAll(async () => {
  const hall = await db.user.create({
    data: {
      email: `hall-${key}@example.test`,
      name: "Halle",
      passwordHash: "unused",
      mustChangePassword: false,
      roles: { create: { roleId: "HALL_CATERING" } },
    },
  });
  const helper = await db.user.create({
    data: {
      email: `helper-${key}@example.test`,
      name: "Helfer",
      passwordHash: "unused",
      mustChangePassword: false,
      member: { create: { firstName: "Helfer", lastName: key } },
    },
    include: { member: true },
  });
  hallId = hall.id;
  helperId = helper.id;
  memberId = helper.member!.id;
  ownTeam = (
    await db.team.create({
      data: { name: `own-${key}`, members: { create: { memberId } } },
    })
  ).id;
  otherTeam = (await db.team.create({ data: { name: `other-${key}` } })).id;
});
afterAll(async () => {
  await db.$disconnect();
});

test("drafts are private; granted coordinator can save, lock and publish a manual plan", async () => {
  const start = "2085-01-13T10:00",
    end = "2085-01-13T16:00";
  const create = {
    start,
    end,
    title: "Manuell",
    venue: key,
    notes: "",
    people: 2,
    duration: 150,
  };
  await expect(
    hallWrite(helperId, (tx) => newPlan(tx, create)),
  ).rejects.toThrow("Zugriff");
  const { id } = await hallWrite(hallId, (tx) => newPlan(tx, create));
  const scope = hallPlanScope([], true);
  const draft = await db.hallPlan.findUniqueOrThrow({
    where: { id },
    include: { shifts: { orderBy: { startsAt: "asc" } } },
  });
  const changes = {
    id,
    revision: 0,
    start,
    end,
    title: draft.title,
    venue: draft.venue,
    notes: "",
    shifts: draft.shifts.map((shift, index) => ({
      id: shift.id,
      start: wallValue(shift.startsAt),
      end: wallValue(shift.endsAt),
      teamId: index === 0 ? ownTeam : null,
      memberIds: index === 0 ? [memberId] : [],
      people: 2,
      locked: index === 0,
    })),
    tasks: { PURCHASE: [memberId], OPEN: [], CLOSE: [] },
  };
  await hallWrite(hallId, (tx) => savePlan(tx, changes));
  expect(await db.hallPlan.count({ where: { id, AND: [scope] } })).toBe(0);
  await expect(
    hallWrite(hallId, (tx) =>
      savePlan(tx, {
        ...changes,
        revision: 1,
        shifts: changes.shifts.slice(1),
      }),
    ),
  ).rejects.toThrow("Gesperrte");
  await expect(
    hallWrite(hallId, (tx) => publishPlan(tx, id, 0, true)),
  ).rejects.toThrow("zwischenzeitlich");
  await hallWrite(hallId, (tx) => publishPlan(tx, id, 1, true));
  expect(await db.hallPlan.count({ where: { id, AND: [scope] } })).toBe(1);
  expect(
    await db.hallPlan.count({
      where: { id, AND: [hallPlanScope([otherTeam], true)] },
    }),
  ).toBe(1);
});

test("confirmed imports deduplicate and automatic replanning preserves assignments", async () => {
  const row: ImportRow = {
    date: "2085-02-11",
    time: "15:00",
    end: "16:30",
    home: "TSV",
    away: "Gast",
    venue: key,
    number: "123",
    teamLabel: "",
    teamId: ownTeam,
    ownHome: true,
    league: "",
  };
  const result = await hallWrite(hallId, (tx) =>
    importMatches(tx, [row, row, { ...row, number: "" }]),
  );
  expect(result).toEqual({ inserted: 1, duplicates: 2, teams: 0 });
  const config: Options = {
    from: "2085-02-01",
    to: "2085-02-28",
    before: 0,
    after: 0,
    duration: 90,
    people: 3,
    matchBefore: 0,
    matchAfter: 0,
    travel: 0,
    pause: 0,
    max: 10,
    teamIds: [ownTeam, otherTeam],
    excluded: [],
    targets: {},
    blocks: [],
    rules: [],
    blockedMemberIds: [],
    days: [],
  };
  expect(
    await hallWrite(hallId, (tx) => generateSeason(tx, config)),
  ).toMatchObject({ created: 1, assigned: 1 });
  const plans = await db.hallPlan.findMany({
    where: { day: row.date, venue: key },
    include: { shifts: true },
  });
  expect(plans).toHaveLength(1);
  expect(plans[0].shifts[0].teamId).toBe(otherTeam);
  expect(
    await hallWrite(hallId, (tx) =>
      generateSeason(tx, { ...config, excluded: [otherTeam] }),
    ),
  ).toMatchObject({ created: 0, assigned: 0 });
  expect(
    (
      await db.hallShift.findUniqueOrThrow({
        where: { id: plans[0].shifts[0].id },
      })
    ).teamId,
  ).toBe(otherTeam);
  await db.hallShift.update({
    where: { id: plans[0].shifts[0].id },
    data: { teamId: ownTeam },
  });
  await expect(
    hallWrite(hallId, (tx) => publishPlan(tx, plans[0].id, 0, true)),
  ).rejects.toThrow("Eigenes Spiel");
});

test("one shared catering for both halls with extra person and cakes", async () => {
  // Eigener Tag je Lauf, damit alte Testdaten nicht stören.
  const random = (n: number) => Math.floor(Math.random() * n);
  const day = `20${90 + random(10)}-0${1 + random(9)}-1${random(10)}`;
  const base: ImportRow = {
    date: day,
    time: "14:00",
    end: "15:30",
    home: "TSV",
    away: "Gast",
    venue: key + "-A",
    number: "",
    teamLabel: "",
    teamId: ownTeam,
    ownHome: true,
    league: "",
  };
  await hallWrite(hallId, (tx) =>
    importMatches(tx, [
      base,
      { ...base, venue: key + "-B", time: "16:00", end: "17:30" },
    ]),
  );
  const result = await hallWrite(hallId, (tx) =>
    generateSeason(tx, {
      from: day,
      to: day,
      before: 60,
      after: 0,
      duration: 120,
      people: 2,
      matchBefore: 0,
      matchAfter: 0,
      travel: 0,
      pause: 0,
      max: 10,
      teamIds: [ownTeam, otherTeam],
      excluded: [],
      targets: {},
      blocks: [],
      rules: [],
      blockedMemberIds: [],
      days: [{ day, merge: true, cakes: 2, extra: [day + "T13:00"] }],
    }),
  );
  expect(result).toMatchObject({ created: 1, cakes: { created: 2, assigned: 2 } });
  const plan = await db.hallPlan.findFirstOrThrow({
    where: { day, venue: { startsWith: key } },
    include: { shifts: { orderBy: { startsAt: "asc" } }, cakes: true },
  });
  expect(plan.venue).toBe(`${key}-A + ${key}-B`);
  expect(plan.shifts.map((shift) => shift.requiredHelpers)).toEqual([3, 2]);
  expect(new Set(plan.cakes.map((cake) => cake.teamId))).toEqual(
    new Set([ownTeam, otherTeam]),
  );
});

test("staffing is scoped to team managers and editable in place after publication", async () => {
  const admin = await db.user.create({
    data: {
      email: `staff-admin-${key}@example.test`,
      name: "Admin",
      passwordHash: "unused",
      mustChangePassword: false,
      roles: { create: { roleId: "CLUB_ADMIN" } },
    },
  });
  const second = await db.user.create({
    data: {
      email: `staff-manager-${key}@example.test`,
      name: "Zweite Person",
      passwordHash: "unused",
      mustChangePassword: false,
      member: { create: { firstName: "Zweite", lastName: key } },
    },
    include: { member: true },
  });
  const additionalId = second.member!.id;
  await expect(
    saveHallManagers(helperId, {
      id: ownTeam,
      memberIds: [memberId],
      previousMemberIds: [],
    }),
  ).rejects.toThrow("Zugriff");
  await saveHallManagers(admin.id, {
    id: ownTeam,
    memberIds: [memberId, additionalId],
    previousMemberIds: [],
  });
  await saveHallManagers(hallId, {
    id: otherTeam,
    memberIds: [additionalId],
    previousMemberIds: [],
  });
  expect(await db.hallTeamManager.count({ where: { teamId: ownTeam } })).toBe(
    2,
  );

  const { id } = await hallWrite(hallId, (tx) =>
    newPlan(tx, {
      start: "2085-03-15T10:00",
      end: "2085-03-15T14:00",
      duration: 120,
      title: "Fest",
      venue: key,
      notes: "",
      people: 3,
    }),
  );
  const [first, later] = await db.hallShift.findMany({
    where: { planId: id },
    orderBy: { startsAt: "asc" },
  });
  const editTeam = (
    actorId: string,
    shiftId: string,
    revision: number,
    teamId: string | null,
  ) =>
    saveShiftStaffing(actorId, { kind: "team", id: shiftId, revision, teamId });
  const editPeople = (
    actorId: string,
    shiftId: string,
    revision: number,
    names: string[],
    removedMemberIds: string[] = [],
  ) =>
    saveShiftStaffing(actorId, {
      kind: "people",
      id: shiftId,
      revision,
      names,
      removedMemberIds,
    });
  await expect(editPeople(helperId, first.id, 0, ["Gast"])).rejects.toThrow(
    "Berechtigung",
  );
  await editTeam(hallId, first.id, 0, ownTeam);
  await editTeam(admin.id, later.id, 0, otherTeam);
  await db.hallShift.update({
    where: { id: first.id },
    data: {
      locked: true,
      members: { connect: { id: memberId } },
    },
  });
  expect(
    await db.hallPlan.count({
      where: { id, AND: [hallPlanScope([ownTeam], true)] },
    }),
  ).toBe(1);
  expect(
    await db.hallPlan.count({ where: { id, AND: [hallPlanScope([], true)] } }),
  ).toBe(0);

  await expect(editTeam(helperId, first.id, 1, otherTeam)).rejects.toThrow(
    "dürfen Mannschaften",
  );
  await expect(editPeople(helperId, later.id, 1, ["Gast"])).rejects.toThrow(
    "Berechtigung",
  );
  await expect(
    editPeople(helperId, first.id, 1, ["A", "B", "C"]),
  ).rejects.toThrow("mehr Personen");
  await expect(
    editPeople(helperId, first.id, 1, [], [additionalId]),
  ).rejects.toThrow("nicht zugeteilt");
  await expect(
    hallWrite(helperId, (tx) => publishPlan(tx, id, 2, true)),
  ).rejects.toThrow("Zugriff");
  await hallWrite(hallId, (tx) => publishPlan(tx, id, 2, true));
  const before = await db.hallShift.findUniqueOrThrow({
    where: { id: later.id },
  });
  await editPeople(helperId, first.id, 1, ["", "Freier Name"]);
  await expect(
    editPeople(second.id, first.id, 1, ["Veraltet"]),
  ).rejects.toThrow("zwischenzeitlich");
  await editTeam(hallId, first.id, 2, otherTeam);
  expect(
    await db.hallShift.findUniqueOrThrow({
      where: { id: first.id },
      include: { members: { select: { id: true } } },
    }),
  ).toMatchObject({
    locked: true,
    teamId: otherTeam,
    helperNames: ["", "Freier Name"],
    members: [{ id: memberId }],
  });
  expect(
    await db.hallShift.findUniqueOrThrow({ where: { id: later.id } }),
  ).toEqual(before);
  await expect(editPeople(helperId, first.id, 3, [])).rejects.toThrow(
    "Berechtigung",
  );
  await editPeople(second.id, first.id, 3, ["Neuer Name"], [memberId]);
  await editTeam(admin.id, first.id, 4, null);
  await expect(editPeople(second.id, first.id, 5, [])).rejects.toThrow(
    "Berechtigung",
  );
  expect(
    await db.hallShift.findUniqueOrThrow({ where: { id: first.id } }),
  ).toMatchObject({
    teamId: null,
    helperNames: ["Neuer Name"],
    staffingRevision: 5,
  });
  expect(
    await db.hallPlan.count({ where: { id, AND: [hallPlanScope([], true)] } }),
  ).toBe(1);
  expect(
    await db.hallPlan.count({ where: { id, AND: [hallPlanScope([], false)] } }),
  ).toBe(0);
  await saveHallManagers(hallId, {
    id: otherTeam,
    memberIds: [],
    previousMemberIds: [additionalId],
  });
  await expect(editPeople(second.id, later.id, 1, [])).rejects.toThrow(
    "Berechtigung",
  );
});

test("a published plan keeps its assignments when time and task names are updated", async () => {
  const plan = await hallWrite(hallId, (tx) =>
    newPlan(tx, {
      start: "2085-08-15T09:00",
      end: "2085-08-15T13:00",
      duration: 120,
      title: "Veröffentlichtes Fest",
      venue: key,
      notes: "",
      people: 3,
    }),
  );
  await db.hallTask.create({
    data: {
      planId: plan.id,
      kind: "PURCHASE",
      members: { connect: { id: memberId } },
    },
  });
  await hallWrite(hallId, (tx) => publishPlan(tx, plan.id, 0, true));
  const [first, second] = await db.hallShift.findMany({
    where: { planId: plan.id },
    orderBy: { startsAt: "asc" },
  });
  await saveShiftStaffing(hallId, {
    kind: "team",
    id: first.id,
    revision: 0,
    teamId: ownTeam,
    times: { start: "2085-08-15T09:30", end: "2085-08-15T11:00" },
  });
  await hallWrite(hallId, (tx) =>
    saveHallTaskNames(tx, {
      id: plan.id,
      revision: 2,
      names: { PURCHASE: ["Kim"], OPEN: ["Alex"], CLOSE: ["Jan"] },
    }),
  );
  const current = await db.hallPlan.findUniqueOrThrow({
    where: { id: plan.id },
    include: {
      shifts: { orderBy: { startsAt: "asc" } },
      tasks: { include: { members: true } },
    },
  });
  expect(current.publishedAt).not.toBeNull();
  expect(wallValue(current.shifts[0].startsAt)).toBe("2085-08-15T09:30");
  expect(current.shifts[0].teamId).toBe(ownTeam);
  expect(current.shifts[1]).toEqual(second);
  expect(current.tasks).toEqual(
    expect.arrayContaining([
      expect.objectContaining({
        kind: "PURCHASE",
        helperNames: ["Kim"],
        members: [expect.objectContaining({ id: memberId })],
      }),
      expect.objectContaining({ kind: "OPEN", helperNames: ["Alex"] }),
      expect.objectContaining({ kind: "CLOSE", helperNames: ["Jan"] }),
    ]),
  );
});

test("one festival save moves the date, keeps midnight offsets and saves names atomically", async () => {
  const { id } = await hallWrite(hallId, (tx) =>
    newPlan(tx, {
      start: "2085-09-15T22:00",
      end: "2085-09-16T02:00",
      duration: 120,
      title: "Fest über Mitternacht",
      venue: key,
      notes: "",
      people: 3,
    }),
  );
  await hallWrite(hallId, (tx) => publishPlan(tx, id, 0, true));
  const [first, second] = await db.hallShift.findMany({
    where: { planId: id },
    orderBy: { startsAt: "asc" },
  });
  const people = (name: string) => ({ names: [name], removedMemberIds: [] });
  const edits = {
    id,
    revision: 1,
    day: "2085-09-21",
    tasks: { PURCHASE: ["Kim"], OPEN: ["Alex"], CLOSE: ["Jan"] },
    shifts: [
      {
        id: first.id,
        schedule: { start: "21:30", end: "00:00", teamId: ownTeam },
        people: people("Toni"),
      },
      {
        id: second.id,
        schedule: { start: "00:00", end: "02:30", teamId: otherTeam },
      },
    ],
  };
  await expect(
    saveFestChanges(hallId, {
      ...edits,
      shifts: [
        ...edits.shifts,
        { id: "fremde-schicht", people: people("Nein") },
      ],
    }),
  ).rejects.toThrow("Schichtzuordnung");
  expect(await db.hallTask.count({ where: { planId: id } })).toBe(0);
  expect(await db.hallShift.findUnique({ where: { id: first.id } })).toEqual(
    first,
  );

  await saveFestChanges(hallId, edits);
  const current = await db.hallPlan.findUniqueOrThrow({
    where: { id },
    include: { shifts: { orderBy: { startsAt: "asc" } }, tasks: true },
  });
  expect(current).toMatchObject({
    day: "2085-09-21",
    revision: 2,
    shifts: [
      { id: first.id, teamId: ownTeam, helperNames: ["Toni"] },
      { id: second.id, teamId: otherTeam, helperNames: [] },
    ],
  });
  expect(current.publishedAt).not.toBeNull();
  expect(wallValue(current.startsAt)).toBe("2085-09-21T21:30");
  expect(wallValue(current.endsAt)).toBe("2085-09-22T02:30");
  expect(
    current.shifts.map((shift) => [
      wallValue(shift.startsAt),
      wallValue(shift.endsAt),
    ]),
  ).toEqual([
    ["2085-09-21T21:30", "2085-09-22T00:00"],
    ["2085-09-22T00:00", "2085-09-22T02:30"],
  ]);
  expect(
    current.tasks.map(({ kind, helperNames }) => [kind, helperNames]),
  ).toEqual(
    expect.arrayContaining([
      ["PURCHASE", ["Kim"]],
      ["OPEN", ["Alex"]],
      ["CLOSE", ["Jan"]],
    ]),
  );
  await expect(saveFestChanges(hallId, edits)).rejects.toThrow(
    "zwischenzeitlich",
  );
});

test("festival save allows team managers to change only their own shift names", async () => {
  const { id } = await hallWrite(hallId, (tx) =>
    newPlan(tx, {
      start: "2085-10-15T10:00",
      end: "2085-10-15T14:00",
      duration: 120,
      title: "Namen pro Mannschaft",
      venue: key,
      notes: "",
      people: 3,
    }),
  );
  const [first, second] = await db.hallShift.findMany({
    where: { planId: id },
    orderBy: { startsAt: "asc" },
  });
  await saveFestChanges(hallId, {
    id,
    revision: 0,
    shifts: [
      {
        id: first.id,
        schedule: { start: "10:00", end: "12:00", teamId: ownTeam },
      },
      {
        id: second.id,
        schedule: { start: "12:00", end: "14:00", teamId: otherTeam },
        people: { names: ["Andere Mannschaft"], removedMemberIds: [] },
      },
    ],
  });
  await db.hallTeamManager.upsert({
    where: { teamId_memberId: { teamId: ownTeam, memberId } },
    create: { teamId: ownTeam, memberId },
    update: {},
  });

  const entry = {
    id: first.id,
    people: { names: ["Eins", "Zwei", "Drei"], removedMemberIds: [] },
  };
  const changes = { id, revision: 1, shifts: [entry] };
  await expect(
    saveFestChanges(helperId, { ...changes, day: "2085-10-16" }),
  ).rejects.toThrow("Administratoren");
  await expect(
    saveFestChanges(helperId, {
      ...changes,
      tasks: { PURCHASE: ["Nein"], OPEN: [], CLOSE: [] },
    }),
  ).rejects.toThrow("Administratoren");
  await expect(
    saveFestChanges(helperId, {
      ...changes,
      shifts: [
        {
          ...entry,
          schedule: { start: "10:00", end: "12:00", teamId: otherTeam },
        },
      ],
    }),
  ).rejects.toThrow("Administratoren");
  await expect(
    saveFestChanges(helperId, {
      ...changes,
      shifts: [entry, { ...entry, id: second.id }],
    }),
  ).rejects.toThrow("Berechtigung");
  expect(
    await db.hallShift.findUnique({ where: { id: first.id } }),
  ).toMatchObject({ helperNames: [] });
  expect(
    festChangesSchema.safeParse({ ...changes, publish: true }).success,
  ).toBe(false);
  expect(
    festChangesSchema.safeParse({
      ...changes,
      shifts: [{ ...entry, start: "11:00" }],
    }).success,
  ).toBe(false);
  await saveFestChanges(helperId, changes);
  expect(
    await db.hallShift.findUnique({ where: { id: first.id } }),
  ).toMatchObject({ teamId: ownTeam, helperNames: ["Eins", "Zwei", "Drei"] });
  expect(
    await db.hallShift.findUnique({ where: { id: second.id } }),
  ).toMatchObject({ teamId: otherTeam, helperNames: ["Andere Mannschaft"] });
  expect(await db.hallPlan.findUnique({ where: { id } })).toMatchObject({
    revision: 2,
    day: "2085-10-15",
    publishedAt: null,
  });
});

test("importing a league row creates the missing club team once", async () => {
  const name = `DEMO weibliche B-Jugend ${key.slice(0, 8)}`;
  const row: ImportRow = {
    date: "2086-03-07",
    time: "10:00",
    end: "11:15",
    home: "TSV Denkendorf",
    away: "Gast",
    venue: key,
    number: `neu-${key.slice(0, 8)}`,
    teamLabel: name,
    teamId: `new:${name}`,
    ownHome: true,
    league: "wB-BK-2-NA",
  };
  const result = await hallWrite(hallId, (tx) =>
    importMatches(tx, [row, { ...row, number: `neu2-${key.slice(0, 8)}`, time: "12:00", end: "13:15" }]),
  );
  expect(result).toMatchObject({ inserted: 2, teams: 1 });
  const team = await db.team.findUniqueOrThrow({ where: { name } });
  expect(team.ageGroup).toBe("B-Jugend");
  expect(await db.hallMatch.count({ where: { teamId: team.id } })).toBe(2);
});

test("imported matches can be switched to away and deleted", async () => {
  const row: ImportRow = {
    date: "2091-05-04",
    time: "15:00",
    end: "16:20",
    home: "TSV",
    away: "Gast",
    venue: key + "-plan",
    number: "",
    teamLabel: "",
    teamId: ownTeam,
    ownHome: true,
    league: "",
  };
  await hallWrite(hallId, (tx) => importMatches(tx, [row]));
  const match = await db.hallMatch.findFirstOrThrow({
    where: { venue: row.venue },
  });
  await hallWrite(hallId, (tx) =>
    changeMatch(tx, { action: "home", id: match.id, ownHome: false }),
  );
  expect(
    (await db.hallMatch.findUniqueOrThrow({ where: { id: match.id } }))
      .ownHome,
  ).toBe(false);
  expect(
    await hallWrite(hallId, (tx) =>
      changeMatch(tx, { action: "delete", ids: [match.id] }),
    ),
  ).toEqual({ changed: 1 });
  expect(await db.hallMatch.count({ where: { id: match.id } })).toBe(0);
});

test("BWHV sync adds away games, moves known games and stores results", async () => {
  const known = key.slice(0, 8) + "1";
  const away = key.slice(0, 8) + "2";
  const offset = Math.floor(Math.random() * 20000);
  const day = (n: number) =>
    new Date(Date.UTC(2100, 0, 1 + offset + n)).toISOString().slice(0, 10);
  await hallWrite(hallId, (tx) =>
    importMatches(tx, [
      {
        date: day(0),
        time: "18:00",
        end: "19:20",
        home: "TSV Denkendorf",
        away: "Gast",
        venue: "4009",
        number: known,
        teamLabel: "",
        teamId: ownTeam,
        ownHome: true,
        league: "",
      },
    ]),
  );
  const result = await hallWrite(hallId, (tx) =>
    syncBwhv(tx, [
      {
        number: known,
        league: "M-VL-1-BW",
        date: day(0),
        time: "19:00",
        home: "TSV Denkendorf",
        away: "Gast",
        venue: "4009",
        homeGoals: 30,
        guestGoals: 28,
      },
      {
        number: away,
        league: "wB-BK-2-NA",
        date: day(1),
        time: "14:00",
        home: "SG Fremd",
        away: "TSV Denkendorf",
        venue: "7777",
        homeGoals: 20,
        guestGoals: 21,
      },
    ]),
  );
  expect(result).toMatchObject({ found: 2, added: 1, updated: 1 });
  const moved = await db.hallMatch.findFirstOrThrow({
    where: { number: known },
  });
  expect(wallValue(moved.startsAt)).toBe(`${day(0)}T19:00`);
  expect(wallValue(moved.endsAt)).toBe(`${day(0)}T20:20`);
  expect([moved.homeGoals, moved.guestGoals, moved.teamId]).toEqual([
    30,
    28,
    ownTeam,
  ]);
  const added = await db.hallMatch.findFirstOrThrow({
    where: { number: away },
    include: { team: true },
  });
  expect(added.ownHome).toBe(false);
  expect(added.team.name).toBe("weibliche B-Jugend");
  expect([added.homeGoals, added.guestGoals]).toEqual([20, 21]);
  expect(wallValue(added.endsAt)).toBe(`${day(1)}T15:10`);
});

test("daily BWHV sync runs once per German calendar day", async () => {
  const attempts = [
    "HALL_BWHV_SYNC",
    "HALL_BWHV_SYNC_AUTO",
    "HALL_BWHV_SYNC_FAILED",
  ];
  await db.auditLog.deleteMany({ where: { action: { in: attempts } } });
  let loads = 0;
  const load = async () => {
    loads += 1;
    return [];
  };
  expect(await dailyBwhvSync(load)).toMatchObject({ found: 0, added: 0 });
  expect(await dailyBwhvSync(load)).toBeNull();
  expect(loads).toBe(1);

  const last = (createdAt: Date) =>
    ({
      auditLog: { findFirst: async () => ({ createdAt }) },
    }) as unknown as Parameters<typeof bwhvSyncDue>[0];
  // 23:30 UTC on 8 Dec is already 9 Dec in Germany.
  const now = new Date("2026-12-08T23:30:00Z");
  expect(await bwhvSyncDue(last(new Date("2026-12-08T22:50:00Z")), now)).toBe(
    true,
  );
  expect(await bwhvSyncDue(last(new Date("2026-12-08T23:10:00Z")), now)).toBe(
    false,
  );

  await db.auditLog.deleteMany({ where: { action: { in: attempts } } });
  expect(
    await dailyBwhvSync(async () => {
      throw new Error("offline");
    }),
  ).toBeNull();
  expect(await bwhvSyncDue()).toBe(false);
  await db.auditLog.deleteMany({ where: { action: { in: attempts } } });
});
