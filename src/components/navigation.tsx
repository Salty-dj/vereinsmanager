"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  CalendarDays,
  LayoutDashboard,
  PartyPopper,
  ListChecks,
  ListTodo,
  Settings,
  ShieldCheck,
  Users,
  Utensils,
  Warehouse,
} from "lucide-react";
export function Navigation({
  admin,
  members,
  stock,
  ready,
}: {
  admin: boolean;
  members: boolean;
  stock: boolean;
  ready: boolean;
}) {
  const path = usePathname();
  const items = [
    { href: "/", label: "Übersicht", icon: LayoutDashboard },
    ...(ready
      ? [{ href: "/dienste", label: "Dienste", icon: CalendarDays }]
      : []),
    ...(ready
      ? [
          {
            href: "/veranstaltungen",
            // Weiches Trennzeichen: auf dem Handy passt das Wort sonst nicht.
            label: "Veranstal\u00ADtungen",
            icon: PartyPopper,
          },
        ]
      : []),
    ...(ready
      ? [{ href: "/hallenbewirtung", label: "Hallenbewirtung", icon: Utensils }]
      : []),
    ...(ready
      ? [
          { href: "/aufgaben", label: "Aufgaben", icon: ListTodo },
          { href: "/checklisten", label: "Checklisten", icon: ListChecks },
        ]
      : []),
    ...(stock
      ?[{ href: "/lager", label: "Lager & Einkauf", icon: Warehouse }]
      : []),
    ...(members
      ? [{ href: "/mitglieder", label: "Mitglieder & Teams", icon: Users }]
      : []),
    ...(admin
      ? [{ href: "/benutzer", label: "Benutzer & Rollen", icon: ShieldCheck }]
      : []),
    { href: "/konto", label: "Mein Konto", icon: Settings },
  ];
  return (
    <nav aria-label="Hauptnavigation" className="main-nav">
      {items.map(({ href, label, icon: Icon }) => {
        const current =
          href === "/" ? path === "/" : path === href || path.startsWith(href + "/");
        return (
          <Link
            key={href}
            href={href}
            className={current ? "current" : ""}
            aria-current={current ? "page" : undefined}
          >
            <Icon size={20} aria-hidden="true" />
            <span>{label}</span>
          </Link>
        );
      })}
    </nav>
  );
}
