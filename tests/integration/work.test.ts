import { randomUUID } from "node:crypto";
import sharp from "sharp";
import { afterAll, beforeAll, expect, test } from "vitest";
import { db } from "../../src/lib/db";
import { preparePhotos } from "../../src/lib/photos";
import {
  attachmentFor,
  taskDetail,
  taskList,
  updateWork,
} from "../../src/lib/work";

if (
  !new URL(
    process.env.DATABASE_URL ?? "postgresql://localhost/invalid",
  ).pathname.endsWith("_test")
)
  throw new Error("Die Aufgabentests benötigen eine getrennte Testdatenbank.");

type Actor = { id: string; roles: ("CLUB_ADMIN" | "MEMBER")[] };
const key = randomUUID().slice(0, 8);
let admin: Actor;
let helper: Actor;
let other: Actor;
let helperMemberId: string;

beforeAll(async () => {
  const make = (name: string, roles: Actor["roles"]) =>
    db.user.create({
      data: {
        name: `DEMO ${name} ${key}`,
        email: `${name}-${key}@example.test`,
        passwordHash: "unused",
        mustChangePassword: false,
        roles: { create: roles.map((roleId) => ({ roleId })) },
      },
    });
  const [a, h, o] = await Promise.all([
    make("admin", ["CLUB_ADMIN"]),
    make("helfer", ["MEMBER"]),
    make("andere", ["MEMBER"]),
  ]);
  admin = { id: a.id, roles: ["CLUB_ADMIN"] };
  helper = { id: h.id, roles: ["MEMBER"] };
  other = { id: o.id, roles: ["MEMBER"] };
  helperMemberId = (
    await db.member.create({
      data: { firstName: "DEMO", lastName: `Helfer ${key}`, userId: h.id },
    })
  ).id;
});
afterAll(async () => {
  await db.$disconnect();
});

test("a damage report becomes a task for the admins, with protected photos", async () => {
  const image = await sharp({
    create: { width: 40, height: 30, channels: 3, background: "#aa0000" },
  })
    .png()
    .toBuffer();
  const photos = await preparePhotos([
    new File([new Uint8Array(image)], "tür.png", { type: "image/png" }),
  ]);
  const taskId = await updateWork(
    helper,
    {
      operation: "damage",
      location: "Halle Süd",
      description: "Tür klemmt",
      highPriority: true,
    },
    photos,
  );
  const task = await db.task.findUniqueOrThrow({
    where: { id: taskId },
    include: { damageReports: true },
  });
  expect(task).toMatchObject({
    title: "Schaden: Halle Süd",
    createdById: helper.id,
    highPriority: true,
    status: "OPEN",
  });
  expect(task.damageReports).toHaveLength(1);
  expect(
    await db.notification.count({
      where: { userId: admin.id, type: "DAMAGE" },
    }),
  ).toBe(1);

  const [photo] = (await taskDetail(helper, taskId))!.photos;
  expect(
    (await attachmentFor(helper, photo.id))?.content?.bytes.length,
  ).toBeGreaterThan(0);
  expect(await attachmentFor(admin, photo.id)).not.toBeNull();
  expect(await attachmentFor(other, photo.id)).toBeNull();
  expect(await taskDetail(other, taskId)).toBeNull();
});

test("only admins create tasks; the assignee is notified and sets the status", async () => {
  const input = {
    operation: "task" as const,
    id: null,
    title: `DEMO Ballwagen ${key}`,
    description: "",
    assigneeId: helper.id,
    dueAt: "2026-12-24",
    highPriority: false,
  };
  await expect(updateWork(helper, input)).rejects.toThrow(
    /Vereinsadministratoren/,
  );
  const taskId = await updateWork(admin, input);
  expect(
    (
      await db.task.findUniqueOrThrow({ where: { id: taskId } })
    ).dueAt?.toISOString(),
  ).toBe("2026-12-24T22:59:00.000Z");
  expect(
    await db.notification.count({ where: { userId: helper.id, type: "TASK" } }),
  ).toBe(1);
  expect((await taskList(helper, "mine")).tasks.map((t) => t.id)).toContain(
    taskId,
  );

  await expect(
    updateWork(other, { operation: "status", taskId, status: "DONE" }),
  ).rejects.toThrow(/nicht gefunden/);
  await updateWork(helper, { operation: "status", taskId, status: "DONE" });
  expect(
    (await db.task.findUniqueOrThrow({ where: { id: taskId } })).status,
  ).toBe("DONE");

  await updateWork(helper, {
    operation: "comment",
    taskId,
    body: "Erledigt, war nur locker.",
  });
  await expect(
    updateWork(helper, { operation: "comment", taskId, body: "" }),
  ).rejects.toThrow(/Kommentar/);
  const detail = await taskDetail(admin, taskId);
  expect(detail?.task.comments.map((c) => c.body)).toEqual([
    "Erledigt, war nur locker.",
  ]);
});

test("a checklist keeps its snapshot and needs all required items to finish", async () => {
  const templateId = await updateWork(admin, {
    operation: "template",
    id: null,
    title: `DEMO Halle abschließen ${key}`,
    items: [
      { title: "Licht aus", required: true },
      { title: "Kühlschrank aufgefüllt", required: false },
    ],
    archived: false,
  });
  const runId = await updateWork(helper, {
    operation: "start",
    templateId,
    shiftId: null,
  });
  await updateWork(admin, {
    operation: "template",
    id: templateId,
    title: `DEMO Halle abschließen ${key}`,
    items: [{ title: "Alles neu", required: true }],
    archived: false,
  });
  const results = await db.checklistResult.findMany({
    where: { executionId: runId },
    orderBy: { id: "asc" },
  });
  expect(results.map((r) => r.titleSnapshot)).toEqual([
    "Licht aus",
    "Kühlschrank aufgefüllt",
  ]);
  const [light, fridge] = results;

  await expect(
    updateWork(other, {
      operation: "check",
      executionId: runId,
      finish: false,
      results: [],
    }),
  ).rejects.toThrow(/nicht gefunden/);
  await expect(
    updateWork(helper, {
      operation: "check",
      executionId: runId,
      finish: true,
      results: [
        { id: light.id, done: false, comment: "" },
        { id: fridge.id, done: true, comment: "" },
      ],
    }),
  ).rejects.toThrow(/Licht aus/);
  await updateWork(helper, {
    operation: "check",
    executionId: runId,
    finish: true,
    results: [
      { id: light.id, done: true, comment: "" },
      { id: fridge.id, done: false, comment: "Cola fehlt" },
    ],
  });
  const run = await db.checklistExecution.findUniqueOrThrow({
    where: { id: runId },
    include: { results: { orderBy: { id: "asc" } } },
  });
  expect(run.completedAt).not.toBeNull();
  expect(run.results.map((r) => [!!r.checkedAt, r.comment])).toEqual([
    [true, ""],
    [false, "Cola fehlt"],
  ]);
  await expect(
    updateWork(helper, { operation: "discard", executionId: runId }),
  ).rejects.toThrow(/abgeschlossen/);
});

test("a duty checklist is started once per shift, only by its helpers", async () => {
  const templateId = await updateWork(admin, {
    operation: "template",
    id: null,
    title: `DEMO Aufschließen ${key}`,
    items: [{ title: "Tür auf", required: true }],
    archived: false,
  });
  const type = await db.dutyType.create({
    data: { name: `DEMO Hallendienst ${key}` },
  });
  await updateWork(admin, {
    operation: "dutyChecklist",
    typeId: type.id,
    templateId,
  });
  const start = new Date(Date.now() + 24 * 3600 * 1000);
  const shift = await db.dutyShift.create({
    data: {
      typeId: type.id,
      startsAt: start,
      endsAt: new Date(+start + 3 * 3600 * 1000),
      location: "Halle",
      requiredHelpers: 1,
      assignments: { create: { memberId: helperMemberId } },
    },
  });
  const input = { operation: "start" as const, templateId, shiftId: shift.id };
  await expect(updateWork(other, input)).rejects.toThrow(/Helfer/);
  const first = await updateWork(helper, input);
  expect(await updateWork(helper, input)).toBe(first);
  expect(
    (await db.checklistExecution.findUniqueOrThrow({ where: { id: first } }))
      .shiftId,
  ).toBe(shift.id);
});
