import { db } from "@/lib/db";
export const dynamic = "force-dynamic";

/** Ob die Bildverarbeitung für Fotos auf diesem Server geladen werden kann. */
async function photosAvailable() {
  try {
    await (
      await import("sharp")
    )
      .default({
        create: { width: 1, height: 1, channels: 3, background: "#000" },
      })
      .jpeg()
      .toBuffer();
    return "ok";
  } catch {
    return "unavailable";
  }
}

export async function GET() {
  try {
    await db.$queryRaw`SELECT 1`;
    return Response.json(
      { status: "ok", photos: await photosAvailable() },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch {
    return Response.json(
      { status: "unavailable" },
      { status: 503, headers: { "Cache-Control": "no-store" } },
    );
  }
}
