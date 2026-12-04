"use client";
import { useEffect, useRef, useState } from "react";

const MAX_SIDE = 1600;
const MAX_FILES = 3;

/** Verkleinert ein Foto im Browser, damit der Upload auch mobil schnell geht. */
async function shrink(file: File): Promise<File> {
  try {
    const bitmap = await createImageBitmap(file, {
      imageOrientation: "from-image",
    });
    const scale = Math.min(1, MAX_SIDE / Math.max(bitmap.width, bitmap.height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(bitmap.width * scale);
    canvas.height = Math.round(bitmap.height * scale);
    canvas
      .getContext("2d")!
      .drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    bitmap.close();
    const blob = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob(resolve, "image/jpeg", 0.85),
    );
    if (!blob) return file;
    return new File([blob], file.name.replace(/\.[^.]*$/, "") + ".jpg", {
      type: "image/jpeg",
    });
  } catch {
    return file;
  }
}

export function PhotoInput({
  label = "Fotos (freiwillig, bis zu 3)",
  name = "photos",
  max = MAX_FILES,
}: {
  label?: string;
  /** Feldname, z. B. „photo:<id>“ für Fotos zu einem Checklisten-Punkt. */
  name?: string;
  /** Wie viele Fotos noch dazu passen. */
  max?: number;
}) {
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const ref = useRef<HTMLInputElement>(null);
  // Nach dem Speichern setzt React das Formular zurück: Hinweis mitleeren.
  useEffect(() => {
    const form = ref.current?.form;
    if (!form) return;
    const clear = () => setNote("");
    form.addEventListener("reset", clear);
    return () => form.removeEventListener("reset", clear);
  }, []);
  return (
    <label className="photo-input">
      {label}
      <input
        ref={ref}
        type="file"
        name={name}
        accept="image/*"
        multiple
        onChange={async (event) => {
          const input = event.currentTarget;
          const files = Array.from(input.files ?? []);
          if (files.length > max) {
            input.value = "";
            setNote(
              max === 1
                ? "Hier passt nur noch 1 Foto."
                : `Bitte höchstens ${max} Fotos wählen.`,
            );
            return;
          }
          if (!files.length) return setNote("");
          setBusy(true);
          setNote("Fotos werden vorbereitet …");
          const small = await Promise.all(files.map(shrink));
          const transfer = new DataTransfer();
          small.forEach((f) => transfer.items.add(f));
          input.files = transfer.files;
          setBusy(false);
          setNote(
            small.length === 1
              ? "1 Foto ausgewählt."
              : `${small.length} Fotos ausgewählt.`,
          );
        }}
      />
      {note && (
        <small
          className="muted"
          aria-live="polite"
          data-busy={busy || undefined}
        >
          {note}
        </small>
      )}
    </label>
  );
}
