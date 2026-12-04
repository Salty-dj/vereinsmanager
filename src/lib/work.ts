import { randomUUID } from "node:crypto";
import type { Prisma, RoleCode } from "@prisma/client";
import { db } from "./db";
import { can } from "./roles";
import { MAX_PHOTOS, type Photo } from "./photos";
import { endOfGermanDay, WorkError, type WorkInput } from "./work-input";
export { taskStatusLabels, workErrorMessage } from "./work-input";

type Actor = { id: string; roles: readonly RoleCode[] };
type Tx = Prisma.TransactionClient;
type Op<K extends WorkInput["operation"]> = Extract<
  WorkInput,
  { operation: K }
>;

const isClub = (actor: Actor) => can(actor.roles, "club");

/** Welche Aufgaben jemand sehen darf: Verwaltung alle, sonst eigene. */
export function visibleTasks(actor: Actor): Prisma.TaskWhereInput {
  if (isClub(actor)) return {};
  return { OR: [{ assigneeId: actor.id }, { createdById: actor.id }] };
}

async function visibleTask(tx: Tx, actor: Actor, taskId: string) {
  const task = await tx.task.findFirst({
    where: { id: taskId, ...visibleTasks(actor) },
  });
  if (!task) throw new WorkError("Die Aufgabe wurde nicht gefunden.");
  return task;
}

function requireClub(actor: Actor) {
  if (!isClub(actor))
    throw new WorkError("Das dürfen nur Vereinsadministratoren.");
}

async function activeUser(tx: Tx, userId: string) {
  const user = await tx.user.findFirst({ where: { id: userId, active: true } });
  if (!user) throw new WorkError("Diese Person wurde nicht gefunden.");
  return user;
}

/** Wozu ein Foto gehört: Aufgabe, Vorlagen-Punkt (Beispiel) oder abgehakter Punkt. */
type PhotoEntity = "Task" | "ChecklistItem" | "ChecklistResult";

async function savePhotos(
  tx: Tx,
  actor: Actor,
  taskId: string,
  photos: Photo[],
  entityType: PhotoEntity = "Task",
) {
  for (const photo of photos)
    await tx.attachment.create({
      data: {
        ownerId: actor.id,
        storageKey: `db:${randomUUID()}`,
        name: photo.name,
        mimeType: "image/jpeg",
        sizeBytes: photo.bytes.byteLength,
        entityType,
        entityId: taskId,
        content: { create: { bytes: Buffer.from(photo.bytes) } },
      },
    });
}

/** Höchstens ${MAX_PHOTOS} Fotos je Checklisten-Punkt. */
async function checkPhotoLimit(
  tx: Tx,
  entityType: PhotoEntity,
  entityId: string,
  adding: number,
) {
  if (!adding) return;
  const existing = await tx.attachment.count({
    where: { entityType, entityId },
  });
  if (existing + adding > MAX_PHOTOS)
    throw new WorkError(
      `Zu einem Punkt passen höchstens ${MAX_PHOTOS} Fotos (schon da: ${existing}).`,
    );
}

async function deletePhotos(
  tx: Tx,
  entityType: PhotoEntity,
  entityIds: string[],
) {
  if (entityIds.length)
    await tx.attachment.deleteMany({
      where: { entityType, entityId: { in: entityIds } },
    });
}

async function notifyAssignee(
  tx: Tx,
  actor: Actor,
  task: { title: string; assigneeId: string | null },
) {
  if (!task.assigneeId || task.assigneeId === actor.id) return;
  await tx.notification.create({
    data: {
      userId: task.assigneeId,
      type: "TASK",
      title: "Neue Aufgabe für dich",
      body: task.title,
    },
  });
}

type Result = { entity: string; id: string };

async function record(
  tx: Tx,
  actor: Actor,
  input: WorkInput,
  photos: Photo[],
): Promise<Result> {
  switch (input.operation) {
    case "task":
      return saveTask(tx, actor, input);
    case "damage":
      return reportDamage(tx, actor, input, photos);
    case "status": {
      const task = await visibleTask(tx, actor, input.taskId);
      if (!isClub(actor) && task.assigneeId !== actor.id)
        throw new WorkError(
          "Den Stand ändert, wer die Aufgabe erledigt, oder die Vereinsverwaltung.",
        );
      await tx.task.update({
        where: { id: task.id },
        data: { status: input.status },
      });
      return { entity: "Task", id: task.id };
    }
    case "comment": {
      const task = await visibleTask(tx, actor, input.taskId);
      if (!input.body && photos.length === 0)
        throw new WorkError(
          "Bitte einen Kommentar schreiben oder ein Foto wählen.",
        );
      await savePhotos(tx, actor, task.id, photos);
      if (input.body) {
        const comment = await tx.taskComment.create({
          data: { taskId: task.id, authorId: actor.id, body: input.body },
        });
        return { entity: "TaskComment", id: comment.id };
      }
      return { entity: "Task", id: task.id };
    }
    case "template":
      return saveTemplate(tx, actor, input);
    case "dutyChecklist": {
      requireClub(actor);
      if (
        input.templateId &&
        !(await tx.checklistTemplate.findFirst({
          where: { id: input.templateId, archived: false },
        }))
      )
        throw new WorkError("Die Checkliste wurde nicht gefunden.");
      const type = await tx.dutyType.update({
        where: { id: input.typeId },
        data: { checklistTemplateId: input.templateId },
      });
      return { entity: "DutyType", id: type.id };
    }
    case "start":
      return startChecklist(tx, actor, input);
    case "check":
      return checkChecklist(tx, actor, input, photos);
    case "discard": {
      const run = await ownRun(tx, actor, input.executionId);
      await deletePhotos(
        tx,
        "ChecklistResult",
        run.results.map((r) => r.id),
      );
      await tx.checklistResult.deleteMany({ where: { executionId: run.id } });
      await tx.checklistExecution.delete({ where: { id: run.id } });
      return { entity: "ChecklistExecution", id: run.id };
    }
    case "itemPhotos": {
      requireClub(actor);
      const item = await tx.checklistItem.findUnique({
        where: { id: input.itemId },
      });
      if (!item) throw new WorkError("Diesen Punkt gibt es nicht mehr.");
      if (!photos.length) throw new WorkError("Bitte ein Foto wählen.");
      await checkPhotoLimit(tx, "ChecklistItem", item.id, photos.length);
      await savePhotos(tx, actor, item.id, photos, "ChecklistItem");
      return { entity: "ChecklistItem", id: item.id };
    }
    case "removePhoto": {
      requireClub(actor);
      const photo = await tx.attachment.findFirst({
        where: { id: input.attachmentId, entityType: "ChecklistItem" },
      });
      if (!photo) throw new WorkError("Das Foto wurde nicht gefunden.");
      await tx.attachment.delete({ where: { id: photo.id } });
      return { entity: "Attachment", id: photo.id };
    }
  }
}

async function saveTask(
  tx: Tx,
  actor: Actor,
  input: Op<"task">,
): Promise<Result> {
  requireClub(actor);
  if (input.assigneeId) await activeUser(tx, input.assigneeId);
  const data = {
    title: input.title,
    description: input.description,
    assigneeId: input.assigneeId,
    dueAt: input.dueAt ? endOfGermanDay(input.dueAt) : null,
    highPriority: input.highPriority,
  };
  if (input.id) {
    const before = await visibleTask(tx, actor, input.id);
    const task = await tx.task.update({ where: { id: before.id }, data });
    if (task.assigneeId !== before.assigneeId)
      await notifyAssignee(tx, actor, task);
    return { entity: "Task", id: task.id };
  }
  if (
    input.eventId &&
    !(await tx.event.findUnique({ where: { id: input.eventId } }))
  )
    throw new WorkError("Die Veranstaltung wurde nicht gefunden.");
  const task = await tx.task.create({
    data: { ...data, createdById: actor.id, eventId: input.eventId },
  });
  await notifyAssignee(tx, actor, task);
  return { entity: "Task", id: task.id };
}

async function reportDamage(
  tx: Tx,
  actor: Actor,
  input: Op<"damage">,
  photos: Photo[],
): Promise<Result> {
  const task = await tx.task.create({
    data: {
      title: `Schaden: ${input.location}`.slice(0, 160),
      description: input.description,
      highPriority: input.highPriority,
      createdById: actor.id,
      damageReports: {
        create: { location: input.location, description: input.description },
      },
    },
  });
  await savePhotos(tx, actor, task.id, photos);
  const admins = await tx.user.findMany({
    where: {
      active: true,
      id: { not: actor.id },
      roles: { some: { roleId: { in: ["CLUB_ADMIN", "SUPERADMIN"] } } },
    },
    select: { id: true },
  });
  if (admins.length)
    await tx.notification.createMany({
      data: admins.map((admin) => ({
        userId: admin.id,
        type: "DAMAGE",
        title: input.highPriority
          ? "Dringender Schaden gemeldet"
          : "Schaden gemeldet",
        body: `${input.location}: ${input.description}`.slice(0, 300),
      })),
    });
  return { entity: "Task", id: task.id };
}

async function saveTemplate(
  tx: Tx,
  actor: Actor,
  input: Op<"template">,
): Promise<Result> {
  requireClub(actor);
  const template = input.id
    ? await tx.checklistTemplate.update({
        where: { id: input.id },
        data: { title: input.title, archived: input.archived },
      })
    : await tx.checklistTemplate.create({ data: { title: input.title } });
  await syncItems(tx, template.id, input.items);
  if (input.archived)
    await tx.dutyType.updateMany({
      where: { checklistTemplateId: template.id },
      data: { checklistTemplateId: null },
    });
  return { entity: "ChecklistTemplate", id: template.id };
}

/** Gemeinsames Wort ab 4 Buchstaben, z. B. „Licht aus“ und „Licht überall aus“. */
function sharesWord(a: string, b: string) {
  const words = (text: string) =>
    new Set(
      text
        .toLowerCase()
        .split(/[^\p{L}\p{N}]+/u)
        .filter((w) => w.length >= 4),
    );
  const first = words(a);
  return [...words(b)].some((w) => first.has(w));
}

/**
 * Punkte der Vorlage abgleichen, damit Punkte samt Beispielfotos erhalten
 * bleiben: zuerst gleicher Text, dann gleiche Stelle (Text umformuliert),
 * dann ein gemeinsames Wort (verschoben und umformuliert).
 * Gelöschte Punkte verlieren ihre Fotos. Ausführungen haben eigene Kopien.
 */
async function syncItems(
  tx: Tx,
  templateId: string,
  lines: { title: string; required: boolean }[],
) {
  const old = await tx.checklistItem.findMany({
    where: { templateId },
    orderBy: { position: "asc" },
  });
  const match: (string | null)[] = lines.map(() => null);
  const used = new Set<string>();
  lines.forEach((line, i) => {
    const same = old.find((o) => !used.has(o.id) && o.title === line.title);
    if (same) {
      match[i] = same.id;
      used.add(same.id);
    }
  });
  lines.forEach((_, i) => {
    const there = old[i];
    if (!match[i] && there && !used.has(there.id)) {
      match[i] = there.id;
      used.add(there.id);
    }
  });
  // Verschoben und umformuliert: übrige Punkte mit einem gemeinsamen Wort.
  lines.forEach((line, i) => {
    if (match[i]) return;
    const like = old.find(
      (o) => !used.has(o.id) && sharesWord(o.title, line.title),
    );
    if (like) {
      match[i] = like.id;
      used.add(like.id);
    }
  });
  const gone = old.filter((o) => !used.has(o.id)).map((o) => o.id);
  await deletePhotos(tx, "ChecklistItem", gone);
  await tx.checklistItem.deleteMany({ where: { id: { in: gone } } });
  // Stellen sind je Vorlage eindeutig: erst beiseite, dann an die neue Stelle.
  const kept = match.flatMap((id, position) => (id ? [{ id, position }] : []));
  for (const [i, { id }] of kept.entries())
    await tx.checklistItem.update({
      where: { id },
      data: { position: -1 - i },
    });
  for (const { id, position } of kept)
    await tx.checklistItem.update({
      where: { id },
      data: {
        position,
        title: lines[position].title,
        required: lines[position].required,
      },
    });
  const added = lines.flatMap((line, position) =>
    match[position] ? [] : [{ templateId, position, ...line }],
  );
  if (added.length) await tx.checklistItem.createMany({ data: added });
}

async function startChecklist(
  tx: Tx,
  actor: Actor,
  input: Op<"start">,
): Promise<Result> {
  const template = await tx.checklistTemplate.findFirst({
    where: { id: input.templateId, archived: false },
    include: { items: { orderBy: { position: "asc" } } },
  });
  if (!template) throw new WorkError("Die Checkliste wurde nicht gefunden.");
  const member = await tx.member.findUnique({ where: { userId: actor.id } });
  if (input.shiftId) {
    const shift = await tx.dutyShift.findUnique({
      where: { id: input.shiftId },
      include: { type: true, assignments: { select: { memberId: true } } },
    });
    if (!shift || shift.type.checklistTemplateId !== template.id)
      throw new WorkError("Zu diesem Dienst gehört diese Checkliste nicht.");
    const assigned = shift.assignments.some((a) => a.memberId === member?.id);
    if (!assigned && !isClub(actor))
      throw new WorkError(
        "Diese Checkliste ist für die Helfer dieses Dienstes.",
      );
    const existing = await tx.checklistExecution.findFirst({
      where: { shiftId: shift.id, templateId: template.id },
    });
    if (existing) return { entity: "ChecklistExecution", id: existing.id };
  }
  const run = await tx.checklistExecution.create({
    data: {
      templateId: template.id,
      shiftId: input.shiftId,
      userId: actor.id,
      memberId: member?.id ?? null,
      results: {
        create: template.items.map((item) => ({
          titleSnapshot: item.title,
          required: item.required,
        })),
      },
    },
  });
  return { entity: "ChecklistExecution", id: run.id };
}

/** Laufende Checkliste: Verwaltung, wer sie gestartet hat, oder Helfer des Dienstes. */
async function ownRun(tx: Tx, actor: Actor, executionId: string) {
  const run = await tx.checklistExecution.findUnique({
    where: { id: executionId },
    include: {
      results: true,
      shift: {
        select: {
          assignments: { select: { member: { select: { userId: true } } } },
        },
      },
    },
  });
  const onShift = run?.shift?.assignments.some(
    (a) => a.member.userId === actor.id,
  );
  if (!run || (!isClub(actor) && run.userId !== actor.id && !onShift))
    throw new WorkError("Die Checkliste wurde nicht gefunden.");
  if (run.completedAt)
    throw new WorkError("Diese Checkliste ist schon abgeschlossen.");
  return run;
}

async function checkChecklist(
  tx: Tx,
  actor: Actor,
  input: Op<"check">,
  photos: Photo[],
): Promise<Result> {
  const run = await ownRun(tx, actor, input.executionId);
  const ids = new Set(run.results.map((r) => r.id));
  const byResult = new Map<string, Photo[]>();
  for (const photo of photos) {
    if (!photo.target || !ids.has(photo.target))
      throw new WorkError("Ein Foto gehört zu keinem Punkt dieser Checkliste.");
    byResult.set(photo.target, [...(byResult.get(photo.target) ?? []), photo]);
  }
  for (const [resultId, list] of byResult) {
    await checkPhotoLimit(tx, "ChecklistResult", resultId, list.length);
    await savePhotos(tx, actor, resultId, list, "ChecklistResult");
  }
  const sent = new Map(input.results.map((r) => [r.id, r]));
  const now = new Date();
  for (const result of run.results) {
    const update = sent.get(result.id);
    if (!update) continue;
    const checkedAt = update.done ? (result.checkedAt ?? now) : null;
    if (
      (checkedAt?.getTime() ?? null) !==
        (result.checkedAt?.getTime() ?? null) ||
      update.comment !== result.comment
    )
      await tx.checklistResult.update({
        where: { id: result.id },
        data: { checkedAt, comment: update.comment },
      });
  }
  if (input.finish) {
    const missing = run.results.filter(
      (r) =>
        r.required && !(sent.has(r.id) ? sent.get(r.id)!.done : r.checkedAt),
    );
    if (missing.length)
      throw new WorkError(
        `Noch nicht abgehakt: ${missing.map((r) => r.titleSnapshot).join(", ")}.`,
      );
    await tx.checklistExecution.update({
      where: { id: run.id },
      data: { completedAt: now },
    });
  }
  return { entity: "ChecklistExecution", id: run.id };
}

/** Speichert eine Änderung samt Protokolleintrag. Gibt die betroffene ID zurück. */
export async function updateWork(
  actor: Actor,
  input: WorkInput,
  photos: Photo[] = [],
) {
  return db.$transaction(
    async (tx) => {
      const result = await record(tx, actor, input, photos);
      await tx.auditLog.create({
        data: {
          actorId: actor.id,
          action: input.operation.toUpperCase(),
          entityType: result.entity,
          entityId: result.id,
        },
      });
      return result.id;
    },
    { isolationLevel: "ReadCommitted", maxWait: 5000, timeout: 20000 },
  );
}

/* ---------- Lesen ---------- */

export async function assignableUsers() {
  return db.user.findMany({
    where: { active: true },
    orderBy: { name: "asc" },
    select: { id: true, name: true },
  });
}

const isOverdue = (task: { dueAt: Date | null; status: string }, now: number) =>
  !!task.dueAt && task.status !== "DONE" && task.dueAt.getTime() < now;

export type TaskFilter = "mine" | "open" | "done";

export async function taskList(actor: Actor, filter: TaskFilter) {
  const club = isClub(actor);
  const where: Prisma.TaskWhereInput =
    filter === "done"
      ? { status: "DONE", ...visibleTasks(actor) }
      : filter === "open" && club
        ? { status: { not: "DONE" } }
        : {
            status: { not: "DONE" },
            OR: [{ assigneeId: actor.id }, { createdById: actor.id }],
          };
  const tasks = await db.task.findMany({
    where,
    orderBy:
      filter === "done"
        ? [{ updatedAt: "desc" }]
        : [
            { highPriority: "desc" },
            { dueAt: { sort: "asc", nulls: "last" } },
            { createdAt: "asc" },
          ],
    take: filter === "done" ? 40 : 200,
    include: {
      assignee: { select: { name: true } },
      createdBy: { select: { name: true } },
      _count: { select: { comments: true, damageReports: true } },
    },
  });
  const now = Date.now();
  return {
    club,
    tasks: tasks.map((task) => ({ ...task, overdue: isOverdue(task, now) })),
  };
}

export async function taskDetail(actor: Actor, taskId: string) {
  const task = await db.task.findFirst({
    where: { id: taskId, ...visibleTasks(actor) },
    include: {
      assignee: { select: { id: true, name: true } },
      createdBy: { select: { name: true } },
      damageReports: true,
      comments: {
        orderBy: { createdAt: "asc" },
        include: { author: { select: { name: true } } },
      },
    },
  });
  if (!task) return null;
  const photos = await db.attachment.findMany({
    where: { entityType: "Task", entityId: task.id },
    orderBy: { createdAt: "asc" },
    select: {
      id: true,
      name: true,
      createdAt: true,
      owner: { select: { name: true } },
    },
  });
  const club = isClub(actor);
  return {
    task,
    photos,
    club,
    canChangeStatus: club || task.assigneeId === actor.id,
    overdue: isOverdue(task, Date.now()),
  };
}

/**
 * Foto nur für Personen, die das Zugehörige sehen dürfen: die Aufgabe, die
 * Checkliste (abgehakter Punkt) oder die Vorlage (Beispielfoto).
 */
export async function attachmentFor(actor: Actor, attachmentId: string) {
  const attachment = await db.attachment.findUnique({
    where: { id: attachmentId },
    include: { content: true },
  });
  if (!attachment?.content) return null;
  switch (attachment.entityType) {
    case "Task": {
      const task = await db.task.findFirst({
        where: { id: attachment.entityId, ...visibleTasks(actor) },
        select: { id: true },
      });
      return task ? attachment : null;
    }
    case "ChecklistItem": {
      const item = await db.checklistItem.findFirst({
        where: {
          id: attachment.entityId,
          ...(isClub(actor) ? {} : { template: { archived: false } }),
        },
        select: { id: true },
      });
      return item ? attachment : null;
    }
    case "ChecklistResult": {
      const result = await db.checklistResult.findUnique({
        where: { id: attachment.entityId },
        select: { executionId: true },
      });
      return result && (await executionDetail(actor, result.executionId))
        ? attachment
        : null;
    }
    default:
      return null;
  }
}

type PhotoRef = { id: string; name: string };

/** Fotos zu vielen Punkten auf einmal, gruppiert nach Punkt. */
async function photosOf(entityType: PhotoEntity, entityIds: string[]) {
  const byEntity: Record<string, PhotoRef[]> = {};
  if (!entityIds.length) return byEntity;
  const rows = await db.attachment.findMany({
    where: { entityType, entityId: { in: entityIds } },
    orderBy: { createdAt: "asc" },
    select: { id: true, name: true, entityId: true },
  });
  for (const { entityId, ...photo } of rows)
    (byEntity[entityId] ??= []).push(photo);
  return byEntity;
}

export async function checklistOverview(actor: Actor) {
  const club = isClub(actor);
  const mine: Prisma.ChecklistExecutionWhereInput = club
    ? {}
    : { userId: actor.id };
  const [templates, running, finished, dutyTypes] = await Promise.all([
    db.checklistTemplate.findMany({
      where: club ? {} : { archived: false },
      orderBy: [{ archived: "asc" }, { title: "asc" }],
      include: {
        items: { orderBy: { position: "asc" } },
        dutyTypes: { select: { name: true } },
      },
    }),
    db.checklistExecution.findMany({
      where: { completedAt: null, ...mine },
      orderBy: { createdAt: "desc" },
      take: 30,
      include: {
        template: { select: { title: true } },
        user: { select: { name: true } },
        results: { select: { checkedAt: true } },
      },
    }),
    db.checklistExecution.findMany({
      where: { completedAt: { not: null }, ...mine },
      orderBy: { completedAt: "desc" },
      take: 30,
      include: {
        template: { select: { title: true } },
        user: { select: { name: true } },
        shift: { select: { startsAt: true, type: { select: { name: true } } } },
        results: { select: { checkedAt: true, comment: true } },
      },
    }),
    club
      ? db.dutyType.findMany({ orderBy: { name: "asc" } })
      : Promise.resolve([]),
  ]);
  const itemPhotos = club
    ? await photosOf(
        "ChecklistItem",
        templates.flatMap((t) => t.items.map((i) => i.id)),
      )
    : {};
  return { club, templates, running, finished, dutyTypes, itemPhotos };
}

export async function executionDetail(actor: Actor, executionId: string) {
  const run = await db.checklistExecution.findUnique({
    where: { id: executionId },
    include: {
      template: {
        select: {
          title: true,
          items: {
            orderBy: { position: "asc" },
            select: { id: true, title: true },
          },
        },
      },
      user: { select: { id: true, name: true } },
      shift: {
        select: {
          startsAt: true,
          location: true,
          type: { select: { name: true } },
          assignments: { select: { member: { select: { userId: true } } } },
        },
      },
      results: { orderBy: { id: "asc" } },
    },
  });
  if (!run) return null;
  const onShift = run.shift?.assignments.some(
    (a) => a.member.userId === actor.id,
  );
  if (!isClub(actor) && run.userId !== actor.id && !onShift) return null;
  return run;
}

/**
 * Checkliste mit Fotos: was beim Abhaken fotografiert wurde und, solange sie
 * offen ist, die Beispielfotos der Vorlage (über den Text des Punkts).
 */
export async function executionWithPhotos(actor: Actor, executionId: string) {
  const run = await executionDetail(actor, executionId);
  if (!run) return null;
  const photos = await photosOf(
    "ChecklistResult",
    run.results.map((r) => r.id),
  );
  const examples: Record<string, PhotoRef[]> = {};
  if (!run.completedAt) {
    const items = run.template.items;
    const itemPhotos = await photosOf(
      "ChecklistItem",
      items.map((i) => i.id),
    );
    for (const result of run.results) {
      const item = items.find((i) => i.title === result.titleSnapshot);
      if (item && itemPhotos[item.id])
        examples[result.id] = itemPhotos[item.id];
    }
  }
  return { run, photos, examples };
}
