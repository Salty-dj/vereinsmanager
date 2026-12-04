/** Kleine Fotoleiste; Fotos öffnen sich groß in einem neuen Tab. */
export function PhotoStrip({
  photos,
  label,
  small = false,
}: {
  photos: { id: string; name: string }[];
  /** Beschreibt die Fotos für Screenreader, z. B. „Beispielfoto“. */
  label: string;
  small?: boolean;
}) {
  if (!photos.length) return null;
  return (
    <div className={"photo-grid" + (small ? " is-small" : "")}>
      {photos.map((photo) => (
        <a
          key={photo.id}
          href={`/api/anhaenge/${photo.id}`}
          target="_blank"
          rel="noopener"
        >
          {/* eslint-disable-next-line @next/next/no-img-element -- geschützte Fotos, kein öffentlicher Bildpfad */}
          <img
            src={`/api/anhaenge/${photo.id}`}
            alt={`${label} ${photo.name}`}
            loading="lazy"
          />
        </a>
      ))}
    </div>
  );
}
