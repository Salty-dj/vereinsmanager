import { notFound } from "next/navigation";
import { requireReadyUser } from "@/lib/auth";
import { eventDetail } from "@/lib/events";
import { assignableUsers } from "@/lib/work";
import { EventDetailView } from "@/components/event-detail-view";

export const metadata = { title: "Veranstaltung" };

export default async function EventPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const user = await requireReadyUser();
  const { id } = await params;
  const data = await eventDetail(user, id);
  if (!data) notFound();
  const users = data.rights.club ? await assignableUsers() : [];
  return <EventDetailView data={data} users={users} />;
}
