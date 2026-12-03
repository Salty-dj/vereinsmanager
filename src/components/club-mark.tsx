import Link from "next/link";
// Platzhalter-Wortmarke, bis das offizielle Vereinslogo als Datei vorliegt
// (public/tsv-logo.png bzw. .svg). Bewusst kein nachgezeichnetes Logo.
export function ClubMark({ href }: { href?: string }) {
  const mark = (
    <>
      <span className="club-mark-name">TSV Denkendorf</span>
      <span className="club-mark-unit">Handball · Vereinsmanager</span>
    </>
  );
  return href ? (
    <Link className="club-mark" href={href} aria-label="TSV Vereinsmanager Startseite">
      {mark}
    </Link>
  ) : (
    <span className="club-mark">{mark}</span>
  );
}
