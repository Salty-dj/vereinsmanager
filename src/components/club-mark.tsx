import Image from "next/image";
import Link from "next/link";
// Offizielles Vereinslogo (weiß, transparenter Hintergrund), erzeugt aus
// der Original-Datei des Vereins. Liegt auf dem Vereinsblau der Seitenleiste.
export function ClubMark({ href }: { href?: string }) {
  const mark = (
    <>
      <Image
        className="club-mark-logo"
        src="/tsv-logo.png"
        alt="TSV Denkendorf Handball"
        width={600}
        height={355}
        priority
      />
      <span className="club-mark-unit">Vereinsmanager</span>
    </>
  );
  return href ? (
    <Link className="club-mark" href={href} aria-label="TSV Denkendorf Handball, Vereinsmanager Startseite">
      {mark}
    </Link>
  ) : (
    <span className="club-mark">{mark}</span>
  );
}
