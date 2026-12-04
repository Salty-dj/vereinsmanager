import sharp from "sharp";
import { expect, test } from "vitest";
import {
  imageKind,
  keyedPhotoFiles,
  preparePhotos,
} from "../../src/lib/photos";
import {
  checklistLinesText,
  endOfGermanDay,
  parseChecklistLines,
  workFormToInput,
  workInput,
} from "../../src/lib/work-input";

test("checklist lines: one per line, * marks required items", () => {
  const items = parseChecklistLines(
    "* Licht aus\n\n  Fenster zu \r\n*Tür abschließen\n*",
  );
  expect(items).toEqual([
    { title: "Licht aus", required: true },
    { title: "Fenster zu", required: false },
    { title: "Tür abschließen", required: true },
  ]);
  expect(parseChecklistLines(checklistLinesText(items))).toEqual(items);
});

test("checklist form collects every item, ticks and notes", () => {
  const input = workInput.parse(
    workFormToInput([
      ["operation", "check"],
      ["executionId", "run"],
      ["item:a", ""],
      ["done:a", "on"],
      ["note:a", " alles gut "],
      ["item:b", ""],
      ["note:b", ""],
      ["finish", "1"],
    ]),
  );
  expect(input).toEqual({
    operation: "check",
    executionId: "run",
    finish: true,
    results: [
      { id: "a", done: true, comment: "alles gut" },
      { id: "b", done: false, comment: "" },
    ],
  });
});

test("damage reports need a place and a description", () => {
  const base = {
    operation: "damage",
    location: "Halle",
    description: "Tür klemmt",
  };
  expect(workInput.safeParse(base).success).toBe(true);
  expect(workInput.safeParse({ ...base, location: " " }).success).toBe(false);
  expect(workInput.safeParse({ ...base, description: "" }).success).toBe(false);
});

test("due dates end at the end of the German day, summer and winter", () => {
  expect(endOfGermanDay("2026-12-24").toISOString()).toBe(
    "2026-12-24T22:59:00.000Z",
  );
  expect(endOfGermanDay("2026-07-01").toISOString()).toBe(
    "2026-07-01T21:59:00.000Z",
  );
});

test("images are recognised by their bytes, not their name", () => {
  expect(imageKind(new Uint8Array([0xff, 0xd8, 0xff, 0xe0]))).toBe("jpeg");
  expect(imageKind(new TextEncoder().encode("<svg></svg>"))).toBeNull();
});

test("photos are shrunk, converted to JPEG and stripped of metadata", async () => {
  const big = await sharp({
    create: { width: 3000, height: 2000, channels: 3, background: "#336699" },
  })
    .withExif({ IFD0: { Copyright: "Geheim", Artist: "Kamera" } })
    .jpeg()
    .toBuffer();
  const [photo] = await preparePhotos([
    new File([new Uint8Array(big)], "IMG 1234.jpeg", { type: "image/jpeg" }),
  ]);
  expect(photo.name).toBe("IMG 1234.jpg");
  const meta = await sharp(photo.bytes).metadata();
  expect([meta.format, meta.width, meta.height]).toEqual(["jpeg", 1600, 1067]);
  expect(meta.exif).toBeUndefined();

  await expect(
    preparePhotos([new File(["<svg/>"], "bild.jpg", { type: "image/jpeg" })]),
  ).rejects.toThrow(/JPG, PNG oder WebP/);
});

test("checklist can be started without a shift", () => {
  expect(
    workInput.parse(
      workFormToInput([
        ["operation", "start"],
        ["templateId", "tpl"],
      ]),
    ),
  ).toEqual({ operation: "start", templateId: "tpl", shiftId: null });
});

test("photos per checklist item are grouped and limited", () => {
  const data = new FormData();
  const file = (name: string) =>
    new File([new Uint8Array([1, 2, 3])], name, { type: "image/jpeg" });
  data.append("photo:a", file("1.jpg"));
  data.append("photo:a", file("2.jpg"));
  data.append("photo:b", file("3.jpg"));
  data.append("photo:c", new File([], ""));
  data.append("note:a", "text");
  const groups = keyedPhotoFiles(data, "photo:");
  expect([...groups].map(([k, v]) => [k, v.length])).toEqual([
    ["a", 2],
    ["b", 1],
  ]);
  data.append("photo:a", file("4.jpg"));
  data.append("photo:a", file("5.jpg"));
  expect(() => keyedPhotoFiles(data, "photo:")).toThrow(/je Punkt/);
});
