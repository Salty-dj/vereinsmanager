# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

Mitglieder der Handballabteilung des TSV Denkendorf: Spielerinnen, Spieler, Eltern und ehrenamtliche Helfer. Sie schauen meist am Handy nach, welche Dienste anstehen, tragen sich ein, tauschen Dienste und sehen ihre Aufgaben. Unter den Helfern sind auch ältere und wenig technikaffine Ehrenamtliche.

Trainer, Mannschaftsverantwortliche, Vereinsadministration und Vorstand planen Dienste, Hallenbewirtung, Mitglieder und Rollen eher am PC. Beide Geräte sind gleich wichtig (bestätigt).

## Product Purpose

Ein geschützter digitaler Vereinsraum für die Handballabteilung: Mitglieder und Mannschaften, Dienstplanung mit Selbstanmeldung und Diensttausch, Hallenbewirtung pro Saison, Benutzer und Rollen. Erfolg heißt: Jeder Helfer findet in Sekunden seinen nächsten Dienst. Die Planenden sehen, wo noch Leute fehlen, ohne Listen per WhatsApp herumzuschicken.

## Positioning

Kein generisches Vereinstool von der Stange, sondern das eigene Werkzeug der Abteilung: Es ist auf ihre Abläufe (Hallenbewirtung, Mannschaftsdienste, Diensttausch mit Freigabe) zugeschnitten und läuft ohne kostenpflichtige Dienste.

## Operating Context

- Am Handy unterwegs, in der Halle oder abends zu Hause; als PWA installierbar.
- Am PC für Planung, Saisonaufbau der Hallenbewirtung, Druck des Bewirtungsplans und die Benutzerverwaltung.
- Der Bewirtungsplan wird auch ausgedruckt (Druckansicht vorhanden).

## Capabilities and Constraints

- Next.js 16, React 19, Tailwind 4, lokal gepflegte UI-Komponenten nach shadcn/ui-Muster, lucide-react-Icons. PostgreSQL/Prisma, Deploy auf Render (Branch `feat/render-supabase`).
- Sechs kombinierbare Rollen; Navigation und Inhalte hängen von Rollen ab.
- Module: Dashboard, Dienste, Hallenbewirtung, Mitglieder & Teams, Benutzer & Rollen, Mein Konto, Anmeldung.
- Lager und Einkauf (Artikel, Lagerorte, Buchungen, Bestellungen, Wareneingang, Inventur) ist gebaut, ebenso Aufgaben, Schadensmeldungen und Checklisten. Geplant (noch nicht gebaut): Veranstaltungen, Theke und Finanzen (siehe `docs/ROADMAP.md`).
- Leerzustände zeigen echte Nullen, nie erfundene Vereinsdaten. Offline gibt es nur eine öffentliche Hinweisseite.
- Sprache: Deutsch.

## Brand Commitments

- Name: „TSV Vereinsmanager“, Verein TSV Denkendorf, Abteilung Handball.
- Vereinsfarben Blau-Weiß sind verbindlich (bestätigt).
- Das offizielle Vereinswappen soll eingebaut werden. Die Datei liefert der Nutzer nach. Bis dahin kein nachgezeichnetes oder erfundenes Wappen verwenden.
- Ton: freundlich, einfach, kameradschaftlich („Gemeinsam für unseren Verein“).

## Evidence on Hand

- App-Icons unter `public/tsv-icon-*.png`.
- Keine Fotos, Testimonials oder Kennzahlen vorhanden; nichts davon erfinden.

## Product Principles

1. Der nächste eigene Dienst ist immer das Erste, was man sieht.
2. Einfach genug für die ältesten Helfer, schnell genug für die Planenden.
3. Ehrliche Daten: echte Zahlen und echte Leerzustände, keine Platzhalter.
4. Handy und PC sind gleichwertig; Planung am PC darf dichter sein, Mitmachen am Handy muss mühelos sein.

## Accessibility & Inclusion

Ältere und wenig technikaffine Helfer nutzen die App: großzügige Schriftgrößen (keine Mini-Texte unter 12px), hoher Kontrast, große Tippflächen (mindestens 44px), klare deutsche Beschriftungen statt reiner Icons. Mindestens WCAG 2.2 AA.
