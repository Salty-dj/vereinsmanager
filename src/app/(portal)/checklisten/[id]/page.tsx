import { notFound } from "next/navigation";
import { requireReadyUser } from "@/lib/auth";
import { executionWithPhotos } from "@/lib/work";
import { ChecklistRunView } from "@/components/checklist-run-view";

export const metadata = { title: "Checkliste" };

export default async function ChecklistRunPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const user = await requireReadyUser();
  const { id } = await params;
  const data = await executionWithPhotos(user, id);
  if (!data) notFound();
  return <ChecklistRunView {...data} />;
}
