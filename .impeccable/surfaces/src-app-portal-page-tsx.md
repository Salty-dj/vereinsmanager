---
version: 1
slug: "src-app-portal-page-tsx"
primary_target: "src/app/(portal)/page.tsx"
related_targets: ["src/app/(portal)/layout.tsx","src/app/anmelden/page.tsx","src/app/globals.css"]
---

# Surface brief: Portal-Shell und Dashboard (gesamter Vereinsmanager)

Scope: alle Portalseiten (Shell, Dashboard, Dienste, Hallenbewirtung, Mitglieder, Benutzer, Konto) und die Anmeldung. Mode: Operate.
Audience/job: Helfer finden am Handy ihren nächsten Dienst und tragen sich in freie Plätze ein; Planende pflegen am PC Dienste, Saison, Mitglieder, Rollen.
Constraints: Funktionen, Texte und Daten bleiben; Blau-Weiß aus dem Logo (#24384f), offizielles Logo als Datei (folgt), große Schrift und Tippflächen für ältere Helfer, WCAG 2.2 AA, Druckansicht der Hallenbewirtung bleibt.

## Direction contract

THESIS: Der Vereinsmanager ist der Spielberichtsbogen der Abteilung: Jede Information steht in einem beschrifteten Formularkasten, jeder Dienst hat sichtbare Eintragskästen pro Platz. Verweigert wird das übliche SaaS-Dashboard mit weichen Karten, Pastell-Icons und Mini-Grautext.

OWN-WORLD: Marineblau #24384f als Seitenleiste und Linienfarbe, weißes Papier auf kühlem Grau #eef2f6, Tinte #14202e. Kästen mit 1px-Linien in Blau, beschriftet mit kleinen Versal-Labels in Barlow Condensed; Fließtext Barlow ab 16px, Ziffern tabellarisch. Signalgelb #f2b705 / Text #8a5a00 nur für offene Plätze und Änderungen. Kein Radius über 4px, keine Schatten, keine Verläufe.

STORY: Wer öffnet, sieht sofort den eigenen nächsten Dienst und wie viele Plätze offen sind; ein Tipp führt zum Eintragen. Planende lesen Wochenbogen und Kennzahlen und springen in die Module.

FIRST VIEWPORT: Links blaue Seitenleiste (Logo oben, nummerierte Navigation 01–06, aktive Zeile weiß). Rechts Kopfzeile mit Spielzeit-Label und Begrüßung, darunter zwei Felder: links „Dein nächster Dienst“ als großer Kasten mit Datumsblock und Zellen (Beginn, Ende, Ort), rechts ein 2×2-Zahlenbogen (offene Plätze gelb). Darunter die Liste. Am Handy: Kopfleiste blau mit Logo, Navigation als waagerechte Leiste, dann nächster Dienst. Primäre Aktion: Button im Dienstkasten.

FORM: Spielberichtsbogen (DHB-Formular), Position 4 der eigenen Liste; seed:590af0e56570896e. Signatur: Eintragskästen pro Platz (belegt = Name, frei = gestrichelt gelb). Raises: geänderte Dienste bleiben gelb markiert (Abflugtafel); sichtbares Raster, auf das alle Kästen einrasten (Crouwel); feste Kennfarbe pro Mannschaft (Liniennetz).

FINISH: unreviewed and undocumented is unfinished; this build ends with the finish review, the verdict, DESIGN.md, and every shipping raster carrying its provenance
