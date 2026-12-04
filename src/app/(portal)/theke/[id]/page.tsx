import { notFound, redirect } from "next/navigation";
import { requireReadyUser } from "@/lib/auth";
import { can } from "@/lib/roles";
import { tillDetail } from "@/lib/till";
import { TillSessionView } from "@/components/till-session-view";

export const metadata = { title: "Kasse" };

export default async function TillSessionPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const user = await requireReadyUser();
  if (!can(user.roles, "till")) redirect("/");
  const data = await tillDetail(user, (await params).id);
  if (!data) notFound();
  return <TillSessionView data={data} />;
}
