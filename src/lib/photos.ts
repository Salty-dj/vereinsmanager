import { WorkError } from "./work-input";

export const MAX_PHOTOS = 3;
const MAX_UPLOAD_BYTES = 8 * 1024 * 1024;

/** Erkennt JPEG, PNG und WebP an den ersten Bytes, nicht am Dateinamen. */
export function imageKind(bytes: Uint8Array) {
  const at = (offset: number, ...values: number[]) =>
    values.every((v, i) => bytes[offset + i] === v);
  if (at(0, 0xff, 0xd8, 0xff)) return "jpeg";
  if (at(0, 0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a)) return "png";
  if (at(0, 0x52, 0x49, 0x46, 0x46) && at(8, 0x57, 0x45, 0x42, 0x50))
    return "webp";
  return null;
}

export type Photo = { name: string; bytes: Uint8Array };

/** Hochgeladene Dateien aus einem Formular holen (leere Felder fallen weg). */
export function photoFiles(data: FormData) {
  const files = data
    .getAll("photos")
    .filter((f): f is File => typeof f !== "string" && f.size > 0);
  if (files.length > MAX_PHOTOS)
    throw new WorkError(`Bitte höchstens ${MAX_PHOTOS} Fotos auf einmal.`);
  return files;
}

/**
 * Prüft und verkleinert Fotos: höchstens 1600 Pixel, JPEG, ohne
 * Zusatzdaten (Aufnahmeort, Kamera). Gedreht wird nach der Kamera-Angabe.
 */
export async function preparePhotos(files: File[]): Promise<Photo[]> {
  if (files.length === 0) return [];
  let sharp: typeof import("sharp").default;
  try {
    sharp = (await import("sharp")).default;
  } catch {
    throw new WorkError(
      "Fotos können gerade nicht verarbeitet werden. Bitte ohne Foto speichern.",
    );
  }
  const photos: Photo[] = [];
  for (const file of files) {
    if (file.size > MAX_UPLOAD_BYTES)
      throw new WorkError("Ein Foto ist zu groß (höchstens 8 MB).");
    const input = new Uint8Array(await file.arrayBuffer());
    if (!imageKind(input))
      throw new WorkError("Bitte nur Fotos als JPG, PNG oder WebP hochladen.");
    let output: Buffer;
    try {
      output = await sharp(input, { limitInputPixels: 50_000_000 })
        .rotate()
        .resize({
          width: 1600,
          height: 1600,
          fit: "inside",
          withoutEnlargement: true,
        })
        .jpeg({ quality: 80, mozjpeg: true })
        .toBuffer();
    } catch {
      throw new WorkError("Ein Foto konnte nicht gelesen werden.");
    }
    const base = file.name
      .replace(/\.[^.]*$/, "")
      .replace(/[^\p{L}\p{N} _-]/gu, "");
    photos.push({
      name: `${base.slice(0, 80) || "Foto"}.jpg`,
      bytes: new Uint8Array(output),
    });
  }
  return photos;
}
