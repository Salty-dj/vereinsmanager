import { currentUser } from "@/lib/auth";
import { attachmentFor } from "@/lib/work";

export const dynamic = "force-dynamic";

/** Fotos nur für angemeldete Personen, die die Aufgabe sehen dürfen. */
export async function GET(
  _request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const user = await currentUser();
  if (!user || user.mustChangePassword)
    return new Response("Nicht angemeldet.", { status: 401 });
  const { id } = await params;
  const attachment = await attachmentFor(user, id);
  if (!attachment?.content)
    return new Response("Nicht gefunden.", { status: 404 });
  return new Response(new Uint8Array(attachment.content.bytes), {
    headers: {
      "Content-Type": "image/jpeg",
      "Content-Length": String(attachment.content.bytes.byteLength),
      "Cache-Control": "private, max-age=86400",
      "Content-Disposition": `inline; filename="${encodeURIComponent(attachment.name)}"`,
      "X-Content-Type-Options": "nosniff",
    },
  });
}
