import { PageTabs } from "@/components/page-tabs";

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
  return <PageTabs label="Lager-Bereiche" tabs={tabs} current={current} />;
}
