import { requireReadyUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { eventList, type EventFilter } from "@/lib/events";
import { EventsView } from "@/components/events-view";

export const metadata = { title: "Veranstaltungen" };

const views: Record<string, EventFilter> = {
  "": "planned",
  nachbereitung: "followUp",
  abgeschlossen: "closed",
};

export default async function EventsPage({
  searchParams,
}: {
  searchParams: Promise<{ ansicht?: string | string[] }>;
}) {
  const user = await requireReadyUser();
  const { ansicht } = await searchParams;
  const key = typeof ansicht === "string" && ansicht in views ? ansicht : "";
  const data = await eventList(user, views[key]);
  const members = data.club
    ? (
        await db.member.findMany({
          where: { active: true },
          orderBy: [{ lastName: "asc" }, { firstName: "asc" }],
          select: { id: true, firstName: true, lastName: true },
        })
      ).map((m) => ({ id: m.id, name: `${m.firstName} ${m.lastName}` }))
    : [];
  return <EventsView data={data} view={key} members={members} />;
}
