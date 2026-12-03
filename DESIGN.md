---
name: TSV Vereinsmanager
description: Der Spielberichtsbogen der Handballabteilung des TSV Denkendorf – beschriftete Formularkästen in Marineblau auf weißem Papier.
colors:
  navy: "#24384f"
  navy-deep: "#1a2a3d"
  navy-hover: "#2f4864"
  band: "#e3e9f0"
  ground: "#eef2f6"
  paper: "#ffffff"
  ink: "#14202e"
  ink-2: "#33445a"
  ink-3: "#50617a"
  line: "#c3cdd9"
  line-soft: "#dde3ea"
  field-stroke: "#8597ab"
  rail-text: "#d6dfe9"
  open: "#7a4f00"
  open-bg: "#fff4d6"
  open-line: "#c98f00"
  ok: "#1f6b45"
  ok-bg: "#e8f4ed"
  error: "#a12f25"
  error-bg: "#fdecea"
  focus: "#3d7bd1"
typography:
  display:
    fontFamily: "Barlow Condensed, Barlow, Segoe UI, sans-serif"
    fontSize: "clamp(32px, 3.2vw, 44px)"
    fontWeight: 700
    lineHeight: 1.1
    letterSpacing: "0.01em"
  headline:
    fontFamily: "Barlow Condensed, Barlow, Segoe UI, sans-serif"
    fontSize: "22px"
    fontWeight: 700
    lineHeight: 1.2
    letterSpacing: "0.02em"
  title:
    fontFamily: "Barlow, Segoe UI, system-ui, sans-serif"
    fontSize: "18px"
    fontWeight: 600
    lineHeight: 1.35
  body:
    fontFamily: "Barlow, Segoe UI, system-ui, sans-serif"
    fontSize: "17px"
    fontWeight: 400
    lineHeight: 1.5
    fontFeature: "tnum"
  label:
    fontFamily: "Barlow Condensed, Barlow, Segoe UI, sans-serif"
    fontSize: "14px"
    fontWeight: 600
    letterSpacing: "0.06em"
  numeral:
    fontFamily: "Barlow Condensed, Barlow, Segoe UI, sans-serif"
    fontSize: "52px"
    fontWeight: 700
    lineHeight: 1.05
rounded:
  box: "3px"
spacing:
  xs: "6px"
  sm: "12px"
  md: "20px"
  lg: "24px"
  xl: "40px"
components:
  button-primary:
    backgroundColor: "{colors.navy}"
    textColor: "{colors.paper}"
    rounded: "{rounded.box}"
    padding: "10px 20px"
    height: "48px"
  button-primary-hover:
    backgroundColor: "{colors.navy-hover}"
  button-outline:
    backgroundColor: "{colors.paper}"
    textColor: "{colors.navy}"
    rounded: "{rounded.box}"
    padding: "10px 20px"
    height: "48px"
  button-outline-hover:
    backgroundColor: "{colors.band}"
  button-danger:
    backgroundColor: "{colors.error}"
    textColor: "{colors.paper}"
    rounded: "{rounded.box}"
    padding: "10px 20px"
    height: "48px"
  input:
    backgroundColor: "{colors.paper}"
    textColor: "{colors.ink}"
    rounded: "{rounded.box}"
    padding: "10px 12px"
    height: "48px"
  badge:
    backgroundColor: "{colors.paper}"
    textColor: "{colors.navy}"
    typography: "{typography.label}"
    rounded: "{rounded.box}"
    padding: "4px 10px"
  badge-open:
    backgroundColor: "{colors.open-bg}"
    textColor: "{colors.open}"
  sheet-head:
    backgroundColor: "{colors.band}"
    textColor: "{colors.ink}"
    typography: "{typography.headline}"
    padding: "12px 20px"
  slot-mine:
    backgroundColor: "{colors.navy}"
    textColor: "{colors.paper}"
    rounded: "{rounded.box}"
    padding: "6px 12px"
    height: "44px"
  slot-open:
    backgroundColor: "{colors.open-bg}"
    textColor: "{colors.open}"
    rounded: "{rounded.box}"
    padding: "6px 12px"
    height: "44px"
  nav-item-current:
    backgroundColor: "{colors.paper}"
    textColor: "{colors.navy}"
    padding: "12px 14px"
    height: "52px"
---

# Design System: TSV Vereinsmanager

## Overview

**Creative North Star: „Der Spielberichtsbogen"**

Der Vereinsmanager sieht aus wie der Bogen, den jede Handballabteilung kennt: weißes Papier, marineblaue Linien, kleine Versal-Beschriftungen über jedem Feld, Zahlen in Kästen. Jede Information steht in einem beschrifteten Kasten, jeder Dienst zeigt seine Plätze als einzelne Eintragskästen. Das ist Werkzeug, kein Prospekt: dicht genug für Planende am PC, groß und eindeutig genug für ältere Helfer am Handy.

Tiefe entsteht nur durch Linien und Flächen (Marineblau, Band-Grau, Papierweiß), nie durch Schatten oder Verläufe. Ecken sind nahezu eckig. Eine einzige Signalfarbe, Gelb, markiert, wo noch etwas fehlt oder neu ist; alles andere bleibt Blau-Weiß, die verbindlichen Vereinsfarben.

Das offizielle Vereinswappen steht noch aus. Bis die Datei vorliegt, ist die Text-Wortmarke (Vereinsname in Barlow Condensed in einem weißen 2px-Rahmen) ein **Platzhalter**. Sie wird ersetzt, nicht weiterentwickelt; ein nachgezeichnetes oder erfundenes Wappen ist ausgeschlossen.

**Key Characteristics:**
- Beschriftete Formularkästen mit 1–2px Linien in Marineblau statt Karten mit Schatten
- Versal-Labels in Barlow Condensed über jedem Wert, Fließtext Barlow ab 16px
- Tabellarische Ziffern überall; große Kennzahlen in Barlow Condensed
- Gelb ausschließlich für offene Plätze und neue/geänderte Einträge
- Marineblaue Seitenleiste als Rahmen, aktive Zeile in Papierweiß
- Tippflächen mindestens 44px, Knöpfe und Felder 48px

## Colors

Blau-Weiß aus dem Vereinslogo, kühles Grau als Tisch, Gelb als einziges Signal.

### Primary
- **Vereinsmarine** (navy): Seitenleiste, Login-Erzählfläche, Linienfarbe aller Kästen, Primärknopf, Datumsblock, belegter eigener Platz, große Kennzahlen. Zugleich `accent-color`, `caret-color` und `theme-color`.
- **Marine Hover** (navy-hover): Hover für Primärknopf und Navigationszeilen.
- **Marine Tief** (navy-deep): definiert, aktuell kaum genutzt; für dunklere Flächen auf Marine reserviert.

### Secondary
- **Signalgelb / Offen** (open-bg Fläche, open-line Linie, open Text): offene Plätze (gestrichelter Eintragskasten), Zahlenfeld „offene Plätze", ungelesene Benachrichtigungen (`is-new`-Zeile), Badges „Neu" und „Wichtig", Bestandswarnungen, Offline-Banner. Hover auf offenen Flächen dunkelt zu #ffedb8 / #ffe9a8 ab.

### Tertiary
- **Bestätigt** (ok / ok-bg) und **Fehler** (error / error-bg): nur in Rückmeldungen (Feedback-Kästen) und im Gefahrenknopf.

### Neutral
- **Papier** (paper): Fläche jedes Kastens, Felds und des Login-Formulars.
- **Tisch** (ground): Seitenhintergrund hinter den Bögen.
- **Band** (band): Kopfband jedes Bogens, Tabellenköpfe, Hover für Sekundärflächen, Fortschrittsspur.
- **Tinte** (ink, ink-2, ink-3): Haupttext, Sekundärtext, Labels und Notizen. ink-3 ist die hellste erlaubte Textfarbe auf Papier.
- **Linie** (line, line-soft): innere Trennlinien zwischen Zellen und Zeilen; die Außenkante eines Kastens ist immer Marine.
- **Feldrand** (field-stroke): Rand ruhender Eingabefelder.
- **Leistentext** (rail-text): Text und Icons auf der Marine-Seitenleiste.
- **Fokus** (focus): 3px-Fokusring mit 3px Abstand auf allen interaktiven Elementen.

**Mannschafts-Kennfarben:** Jede Mannschaft bekommt per Namens-Hash eine feste Farbe aus acht Tönen (#1f6b45, #a4471f, #0f6e7a, #8a6400, #9c2f45, #5b6b1e, #2f6fa8, #6e4a2a; bewusst ohne Marineblau; ohne Mannschaft #6b7a8c). Gleiche Farbe für zwei Mannschaften ist möglich, gezeigt als 12px-Quadrat vor dem Mannschaftsnamen. Diese Farben erscheinen nur in diesem Schlüssel.

### Named Rules
**The Gelb-heißt-offen Rule.** Gelb ist reserviert für offene Plätze und neue oder geänderte Einträge. Es wird nie als Dekor, Akzent oder Markenfarbe verwendet. Wer Gelb sieht, soll wissen: Hier fehlt jemand oder hier ist etwas neu.

**The Blau-Weiß Rule.** Die Vereinsfarben sind verbindlich. Keine weitere Akzentfarbe; Grün und Rot nur für Erfolg und Fehler, Mannschaftsfarben nur im Mannschaftsschlüssel.

## Typography

**Display Font:** Barlow Condensed 500–700 (selbst gehostet, `--font-label`)
**Body Font:** Barlow 400–700 (selbst gehostet, `--font-text`), Fallback Segoe UI, system-ui

**Character:** Die schmale Barlow Condensed liefert die Versal-Beschriftungen und Überschriften eines Sportformulars; Barlow trägt ruhig und gut lesbar den Inhalt. Ziffern sind global tabellarisch (`font-variant-numeric: tabular-nums`).

### Hierarchy
- **Display** (Condensed 700, clamp(32px, 3.2vw, 44px), 1.1, Versalien): Seitentitel im Seitenkopf. Auf der Login-Fläche bis 64px.
- **Headline** (Condensed 700, 22px, 1.2, Versalien): Abschnittstitel; im Bogenkopf 18px, in Panels 20px.
- **Title** (Barlow 600, 18px, 1.35): Zwischentitel in Kästen; Dienstname im Hauptkasten 26px/700.
- **Body** (Barlow 400, 17px, 1.5): Fließtext und Zeileninhalt. Notizen und Metadaten 16px, nie darunter außer Labels.
- **Label** (Condensed 600, 14px, 0.06em, Versalien, ink-3): Feldbeschriftungen, Tabellenköpfe, `dt`, `legend`. Badges 15px.
- **Kennzahl** (Condensed 700, 52px / 40px / 64px Datum): Zahlenbogen, Admin-Kennzahlen, Datumsblock.

### Named Rules
**The Beschriftet-statt-erklärt Rule.** Jeder Wert bekommt ein kurzes Versal-Label darüber, wie ein Feld auf dem Bogen. Kein Wert steht nackt, kein Label steht ohne Wert.

**The Keine-Mini-Schrift Rule.** Kleinste Schrift ist 14px (Labels, mobile Wortmarken-Unterzeile 12px als einzige Ausnahme). Fließ- und Metatext nie unter 16px.

## Layout

Feste marineblaue Seitenleiste (264px, ab 1200px 232px) links, Arbeitsfläche daneben mit maximal 1320px Inhaltsbreite und 40/44px Innenabstand (1200px: 32/28px; Handy: 24/16px). Der Seitenkopf schließt mit einer 3px Marine-Linie ab.

Die Übersicht ist ein zweispaltiges Raster: oben „Dein nächster Dienst" (1.35fr) neben dem 2×2-Zahlenbogen (1fr), darunter Hauptspalte (1.7fr) und Seitenspalte (min. 300px). Abstände zwischen Kästen einheitlich 24px, innerhalb von Kästen 12–20px.

Responsiv: ab 1200px wird der Zahlenbogen eine 4er-Zeile unter dem Dienstkasten; ab 960px einspaltig; ab 760px wird die Seitenleiste zur Kopfleiste (Wortmarke links, Abmelden rechts) mit Navigation als 3-spaltigem Kachelraster, Tabellen werden zu gestapelten Zeilen, der Datumsblock zur waagerechten Leiste und der Hauptknopf volle Breite.

## Elevation & Depth

Flach. Keine Schatten, keine Verläufe. Tiefe entsteht durch Linienstärke (Außenkante 1px Marine, Hauptkasten 2px Marine, Kopfband-Unterkante 2px Marine, innere Trennlinien 1px line/line-soft) und durch Tonstufen (Tisch → Papier → Band → Marine). Die einzige `box-shadow` ist der 3px-Fokushalo um Eingabefelder (#c6d6ea).

### Named Rules
**The Linie-statt-Schatten Rule.** Ein Kasten hebt sich durch seine Marine-Linie ab, nie durch einen Schatten. Wichtigkeit wird durch dickere Linie (2px) oder Marine-Fläche ausgedrückt.

## Shapes

Nahezu eckig: einheitlicher Radius 3px für Knöpfe, Felder, Badges, Eintragskästen, Fieldsets und Rückmeldungen. Kästen (Bögen, Panels, Zahlenbogen, Hauptkasten) und Avatar sind ganz eckig. Zellenraster (`cells`) teilen sich ihre Linien wie auf einem Formular. Der Aufklapppfeil von `details` ist ein gedrehter Linienwinkel, kein Glyphen-Icon.

## Components

### Buttons
Handfest und eindeutig.
- **Shape:** 3px Radius, 2px Rand, Mindesthöhe 48px, Barlow 600 17px.
- **Primär:** Marine-Fläche, weiße Schrift; Hover Marine Hover.
- **Outline / Sekundär:** Papier mit Marine-Rand und -Schrift; Hover Band.
- **Gefahr:** Fehlerrot-Fläche, weiße Schrift.
- **Zustände:** Hover hebt um 1px an, Active drückt auf 0.98; deaktiviert 55% Deckkraft. Übergänge 160ms, Kurve cubic-bezier(0.16, 1, 0.3, 1).

### Badges
- **Style:** Condensed 600 15px Versalien, 1px Marine-Rand, Papier, 3px Radius.
- **Offen-Variante:** Gelbfläche, Gelblinie, Offen-Text („Neu", „Wichtig").
- **Als Umschalter (Link):** 44px hoch; aktuelle Ansicht Marine-Fläche mit weißer Schrift.

### Bogen (Kasten)
- **Corner Style:** eckig.
- **Background:** Papier, 1px Marine-Außenkante.
- **Kopf:** Band-Fläche mit Headline-Schrift, 2px Marine-Unterkante.
- **Inhalt:** Zeilenliste (Datum in Condensed Marine | Inhalt | Badge), Trennlinien line-soft; Fuß mit 16px Notiz und unterstrichenem Marine-Link.
- **Leerzustand:** echte Nullen und ein kurzer Satz, keine erfundenen Daten.

### Inputs / Fields
- **Style:** Papier, 1px Feldrand, 3px Radius, 48px hoch, Label darüber in Barlow 600 16px.
- **Focus:** Rand Marine plus 3px Halo #c6d6ea; globaler Fokusring 3px Fokusblau.
- **Rückmeldung:** Feedback-Kästen in Fehler-, Erfolgs- oder Band-Tönung mit 1px Rand.

### Navigation
- **Desktop:** Liste auf Marine, Zeilen 52px mit 20px-Linien-Icon und Klartext-Label, 1px weiße Trennlinien (18%). Hover Marine Hover; aktuelle Zeile Papierweiß mit Marine-Schrift 700.
- **Handy:** Kachelraster mit 3 Spalten, 64px hoch, Icon über Label.
- **Wortmarke (Platzhalter):** Vereinsname 26px Condensed Versalien plus Zeile „Handball · Vereinsmanager" in einem 2px weißen Rahmen. Wird durch die offizielle Logodatei ersetzt.

### Eintragskästen (Signatur)
Jeder Dienst zeigt seine Plätze als einzelne Kästen (min. 140px × 44px, 1.5px Rand, 3px Radius).
- **Eigener Platz:** Marine-Fläche, weißer Name.
- **Belegt:** Papier, Marine-Rand, Name in ink-2.
- **Frei:** gestrichelter Gelbrand auf Gelbfläche, „frei · eintragen" unterstrichen als Link über die ganze Kastenfläche.

### Hauptkasten „Dein nächster Dienst" und Zahlenbogen
- **Hauptkasten:** 2px Marine-Rahmen, links Marine-Datumsblock (Wochentag / 64px Tag / Monat), rechts Dienstname, Zellenraster (Beginn, Ende, Ort) und Primärknopf.
- **Zahlenbogen:** 2×2-Raster mit Label und 52px Kennzahl in Marine; die Zelle mit offenen Plätzen wird gelb (Fläche, 2px Innenlinie, Zahl in Offen-Text).

## Do's and Don'ts

### Do:
- **Do** jeden Inhalt in einen Kasten mit Marine-Außenkante und Versal-Label setzen.
- **Do** offene Plätze immer als gestrichelte gelbe Eintragskästen zeigen, belegte mit Namen.
- **Do** Gelb nur für offene Plätze und neue/geänderte Einträge verwenden.
- **Do** Tippflächen ab 44px und Knöpfe/Felder ab 48px halten.
- **Do** Mannschaften immer mit ihrer festen Kennfarbe aus dem Namens-Hash markieren.
- **Do** die Text-Wortmarke durch die offizielle Logodatei ersetzen, sobald sie vorliegt.

### Don't:
- **Don't** Schatten, Verläufe oder Radien über 4px verwenden.
- **Don't** Gelb als Dekor, Hervorhebung oder Markenfarbe einsetzen.
- **Don't** ein Vereinswappen nachzeichnen oder erfinden; die Wortmarke bleibt Platzhalter.
- **Don't** Fließ- oder Metatext unter 16px setzen oder Text heller als ink-3 auf Papier.
- **Don't** Icons ohne Klartext-Label als einzige Beschriftung verwenden.
- **Don't** Versal-Überzeilen (Kicker) über Seitentiteln einführen; Labels stehen nur über Werten.
