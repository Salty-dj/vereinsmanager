import { db } from "./db";
import { dutyAccess, dutyScope, managesShift } from "./duties";
import { can } from "./roles";
import type { sessionUser } from "./auth-service";
type User = NonNullable<Awaited<ReturnType<typeof sessionUser>>>;
export async function getDashboard(user: User) {
  const now = new Date();
  const club = can(user.roles, "club");
  const stock = can(user.roles, "stock");
  const finance = can(user.roles, "finance");
  const access = await dutyAccess(db, user);
  const taskWhere = club
    ? { status: { not: "DONE" as const } }
    : { assigneeId: user.id, status: { not: "DONE" as const } };
  const [
    events,
    assignments,
    openTasks,
    taskCount,
    notifications,
    shiftTotals,
    stockRows,
    financeTotal,
    teamHours,
    weekRows,
  ] = await Promise.all([
    db.event.findMany({
      where: { endsAt: { gte: now } },
      orderBy: { startsAt: "asc" },
      take: 4,
      select: {
        id: true,
        title: true,
        type: true,
        startsAt: true,
        location: true,
      },
    }),
    access.memberId
      ? db.dutyAssignment.findMany({
          where: {
            memberId: access.memberId,
            shift: { endsAt: { gte: now }, status: "PLANNED" },
          },
          include: { shift: { include: { type: true } } },
          orderBy: { shift: { startsAt: "asc" } },
          take: 4,
        })
      : Promise.resolve([]),
    db.task.findMany({
      where: taskWhere,
      orderBy: [{ highPriority: "desc" }, { dueAt: "asc" }],
      take: 4,
      select: { id: true, title: true, dueAt: true, highPriority: true },
    }),
    db.task.count({ where: taskWhere }),
    db.notification.findMany({
      where: { userId: user.id },
      orderBy: { createdAt: "desc" },
      take: 4,
      select: {
        id: true,
        title: true,
        body: true,
        createdAt: true,
        readAt: true,
      },
    }),
    db.dutyShift.findMany({
      where: {
        status: "PLANNED",
        endsAt: { gte: now },
        ...dutyScope(access),
      },
      select: {
        requiredHelpers: true,
        _count: { select: { assignments: true } },
      },
    }),
    stock
      ? db.product.findMany({
          where: { archived: false },
          select: {
            id: true,
            name: true,
            unit: true,
            minimumStock: true,
            purchasePriceCents: true,
            movements: { select: { quantity: true } },
          },
        })
      : Promise.resolve([]),
    finance
      ? db.financeTransaction.aggregate({ _sum: { amountCents: true } })
      : Promise.resolve(null),
    can(user.roles, "team")
      ? db.team.findMany({
          where: club ? {} : { id: { in: access.managed } },
          select: {
            name: true,
            members: {
              select: {
                member: {
                  select: {
                    assignments: {
                      where: { shift: { status: "COMPLETED" } },
                      select: { actualMinutes: true, shiftId: true },
                    },
                  },
                },
              },
            },
          },
        })
      : Promise.resolve([]),
    db.dutyShift.findMany({
      where: {
        status: "PLANNED",
        endsAt: { gte: now },
        startsAt: { lt: new Date(+now + 7 * 24 * 60 * 60 * 1000) },
        ...dutyScope(access),
      },
      orderBy: [{ startsAt: "asc" }, { id: "asc" }],
      take: 12,
      select: {
        id: true,
        startsAt: true,
        endsAt: true,
        teamId: true,
        requiredHelpers: true,
        type: { select: { name: true } },
        team: { select: { name: true } },
        assignments: {
          select: {
            id: true,
            memberId: true,
            member: { select: { firstName: true, lastName: true } },
          },
        },
      },
    }),
  ]);
  // Checklisten, die zu den eigenen Diensten schon gestartet wurden.
  const runs = await db.checklistExecution.findMany({
    where: { shiftId: { in: assignments.map((a) => a.shift.id) } },
    select: { id: true, shiftId: true, completedAt: true },
  });
  const shiftRuns = Object.fromEntries(
    runs.map((r) => [r.shiftId!, { id: r.id, done: !!r.completedAt }]),
  );
  // Namen anderer Helfer nur für die Dienstplanung, sonst nur "Belegt".
  const weekShifts = weekRows.map((shift) => {
    const manager = managesShift(access, shift.teamId);
    return {
      id: shift.id,
      startsAt: shift.startsAt,
      endsAt: shift.endsAt,
      typeName: shift.type.name,
      teamName: shift.team?.name ?? null,
      taken: shift.assignments.map((a) => ({
        id: a.id,
        mine: a.memberId === access.memberId,
        label:
          a.memberId === access.memberId
            ? "Du"
            : manager
              ? `${a.member.firstName} ${a.member.lastName}`
              : "Belegt",
      })),
      open: Math.max(0, shift.requiredHelpers - shift.assignments.length),
    };
  });
  const products = stockRows.map((p) => ({
    ...p,
    quantity: p.movements.reduce((sum, m) => sum + m.quantity, 0),
  }));
  const needed = shiftTotals.reduce((n, s) => n + s.requiredHelpers, 0);
  const assigned = shiftTotals.reduce(
    (n, s) => n + Math.min(s.requiredHelpers, s._count.assignments),
    0,
  );
  return {
    weekShifts,
    events,
    assignments,
    shiftRuns,
    openTasks,
    taskCount,
    notifications,
    openPositions: needed - assigned,
    coverage: needed ? Math.round((assigned / needed) * 100) : null,
    stockWarnings: products.filter((p) => p.quantity < p.minimumStock),
    stockValueCents: products.reduce(
      (n, p) => n + p.quantity * p.purchasePriceCents,
      0,
    ),
    financeCents: financeTotal?._sum.amountCents ?? 0,
    teamHours: teamHours.map((t) => ({
      name: t.name,
      hours:
        t.members.reduce(
          (n, m) =>
            n +
            m.member.assignments.reduce(
              (a, d) => a + (d.actualMinutes ?? 0),
              0,
            ),
          0,
        ) / 60,
    })),
    club,
    stock,
    finance,
  };
}
