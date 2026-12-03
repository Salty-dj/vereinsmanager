import Link from "next/link";

const tabs = [
  { href: "/lager", label: "Bestand & Buchen" },
  { href: "/lager/bestellungen", label: "Bestellungen" },
  { href: "/lager/inventur", label: "Inventur" },
] as const;

/** Unterseiten von „Lager & Einkauf“. */
export function StockTabs({
  current,
}: {
  current: (typeof tabs)[number]["href"];
}) {
  return (
    <nav aria-label="Lager-Bereiche" className="stock-tabs">
      {tabs.map((tab) => (
        <Link
          key={tab.href}
          href={tab.href}
          aria-current={tab.href === current ? "page" : undefined}
        >
          {tab.label}
        </Link>
      ))}
    </nav>
  );
}
