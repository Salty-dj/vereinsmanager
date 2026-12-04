# Ausbauplan

## Phase 1 – Grundsystem

Implementiert: Next.js/TypeScript/Tailwind, PostgreSQL-Prisma-Schema, versionierte SQL-Migrationen, passwortbasierte Anmeldung, sichere Sitzungen, kombinierbare Rollen, CLI-Adminbootstrap, verpflichtender erster Passwortwechsel, Benutzer-/Rollenverwaltung, Dashboard aus echten Datenbankabfragen, PWA, Export eigener Profildaten, Audit-Log, Backup-/Wiederherstellungsanleitung, Windows-/Codespaces-Anleitung und CI.

Schemaentitäten für die Phasen 3–7 sind vorbereitet. Es gibt keine angeblich fertigen Platzhalterseiten und keine Produktiv-Demodatensätze.

Abnahme: Client generieren, beide Migrationen auf einer leeren PostgreSQL-17-Datenbank anwenden, Bootstrap starten, Pflicht-Passwortwechsel durchführen, Konten mit mehreren Rollen anlegen, Zugriff als Mitglied gegen Superadministration testen, Sessions widerrufen, eigene Daten exportieren, mobile Ansicht/PWA prüfen sowie Backup wiederherstellen. Linting, Typprüfung, Unit- und Integrationstests und Build müssen bestehen. Native Migrationsausführung und Serverbereitstellung müssen in der Zielumgebung geprüft werden.

## Phase 2 – Mitglieder und Dienste

Implementiert: Mitglieder, Mannschaften und Mehrfachzuordnungen, Verantwortliche, Dienstarten, Schichten, freiwillige Anmeldung, Zuordnung und Kapazitäts-/Zeitkonfliktprüfung. Der Diensttausch erfolgt transaktional nach Zustimmung der Ersatzperson und Freigabe durch die Dienstplanung. Verfügbarkeiten, wöchentliche Wiederholungen, geleistete Stunden und Berechtigungsprüfungen für die eigene Mannschaft sind verfügbar.

## Phase 3 – Lager und Einkauf

Artikel-/Lieferantenverwaltung, Lagerorte, unveränderbare Bestandsbewegungen, Mindestbestände, Reservierungen, Inventur und Teillieferungen. Bestände aus dem Ledger statt frei editierbarer Zahl. Transaktionale Bestell-/Wareneingangsabläufe und Nebenläufigkeitstests.

Teil 1 implementiert (Seite `/lager`, Rolle Lagerverantwortlicher oder Vereinsadministration): Artikel, Kategorien, Lagerorte, Lieferanten, Zugang/Entnahme/Korrektur, Umbuchung, Storno als Gegenbuchung, Mindestbestand und Lagerwert. Wer gebucht hat, steht im Audit-Log. Teil 2 implementiert (`/lager/bestellungen`, `/lager/inventur`): Bestellungen je Lieferant mit Mengenvorschlag aus dem Mindestbestand, Teil-Wareneingang in einen Lagerort, Abschließen oder Stornieren offener Bestellungen, Inventur je Lagerort (Differenzen als Korrekturbuchung, Referenz `INV-…`). Wareneingangs- und Inventurbuchungen werden nicht storniert, sondern korrigiert. Offen: Reservierungen für Veranstaltungen (kommt mit Phase 5).

## Phase 4 – Checklisten, Aufgaben und Schäden

Vorlagen, historisierte Ausführungen mit Titel-/Pflichtfeld-Snapshots, Aufgabenzuordnung, Kommentare und gesicherte Anhänge. Vor Dateiuploads MIME-/Größen-/Dateisignaturprüfung, privater Speicher und autorisierter Abruf implementieren. Uploads sind in Phase 1 bewusst nicht öffentlich erreichbar.

Implementiert (Migration `20261203160000_tasks_checklists`):

- `/aufgaben`: Aufgaben anlegen und zuweisen (Vereinsadministration), Stand ändern (zuständige Person oder Verwaltung), Kommentare. Sichtbar sind Aufgaben für die Verwaltung, die zuständige und die meldende Person. Zuweisung erzeugt eine Mitteilung.
- Schaden melden (alle Angemeldeten): wird zur Aufgabe mit `DamageReport`, Mitteilung an alle Vereinsadministratoren.
- Fotos: höchstens 3 je Meldung oder Kommentar. Im Browser verkleinert, auf dem Server an den Dateibytes geprüft (JPEG/PNG/WebP), mit `sharp` auf 1600 px und JPEG ohne Metadaten (z. B. GPS) umgerechnet und in `AttachmentContent` (bytea) gespeichert. Abruf nur über `/api/anhaenge/[id]` für Personen, die die Aufgabe sehen. `/api/health` meldet `photos: ok`, wenn die Bildverarbeitung läuft.
- `/checklisten`: Vorlagen (ein Punkt pro Zeile, `*` = Pflicht), Ausführung mit Kopie der Punkte, Zwischenspeichern, Abschließen nur mit allen Pflichtpunkten, Bemerkungen, Verlauf.
- Dienstarten können eine Checkliste haben. Eingeteilte Helfer starten sie auf der Übersicht; je Dienst entsteht nur eine Ausführung.

## Phase 5 – Veranstaltungen

Spieltage mit Personal-, Checklisten-, Artikel- und Budgetplanung, Reservierungen, Einkaufsbedarf und Nachbereitung.

Implementiert (Migration `20261204120000_events`):

- `/veranstaltungen`: Liste (Geplant, Nachbereitung, Abgeschlossen). Anlegen und Löschen durch die Vereinsadministration; die verantwortliche Person (Mitglied) darf bearbeiten. Löschen nur ohne Reservierungen, Buchungen und Nachbereitung; Dienste und Aufgaben bleiben erhalten.
- Detailseite: Dienste der Veranstaltung mit Besetzung und Checklisten-Stand, Aufgaben (neue Aufgaben direkt zuordnen), Artikel-Reservierungen je Lagerort, Einkaufsbedarf (Bestand minus Reservierungen anderer offener Veranstaltungen), Budget mit Ausgaben/Einnahmen (`FinanceTransaction`, Kostenstelle „Veranstaltung“).
- Rechte: Artikel planen und Verbrauch buchen = Verwaltung, Verantwortliche oder Lagerverantwortliche; Budget = Verwaltung, Verantwortliche oder Kassenverantwortliche; alle anderen sehen Termine, Dienste und ihre eigenen Aufgaben.
- Nachbereitung: Verbrauch je Artikel wird als Entnahme (Referenz `VA-…`, nicht stornierbar, Korrektur im Lager) gebucht, Reservierungen werden aufgelöst, Notizen gespeichert. Wieder öffnen nur durch die Verwaltung; gebuchter Verbrauch bleibt.
- Offen: Reservierungen im Lager und im Bestellvorschlag berücksichtigen.

## Phase 6 – Theke und Finanzen

Touch-Verkauf, idempotente Abschlüsse, transaktionale Lagerabbuchung und Gegenbuchung bei Storno, Zahlarten, Schicht-/Tagesabschlüsse und interne Auswertungen. Rechtskonformen Kasseneinsatz separat prüfen; keine entsprechende Zusage durch diese Software.

Implementiert (Migration `20261205120000_till`):

- Rollen: Theke = Hallenbewirtung, Kassenverantwortliche und Vereinsadministration; Finanzen = Kassenverantwortliche und Vereinsadministration.
- `/theke`: Kasse je Lagerort öffnen (Wechselgeld, optional Veranstaltung); höchstens eine offene Kasse je Lagerort (Datenbank-Index).
- `/theke/[id]`: Touch-Kasse mit Artikelkacheln (aktive Artikel mit Verkaufspreis, Bestand am Lagerort), Warenkorb, Rückgeldrechner, Zahlarten Bar/Karte/Sonstiges. Preise kommen vom Server. Jeder Verkauf hat einen Schlüssel (`idempotencyKey`); doppelt abgeschickte Verkäufe werden nur einmal gebucht. Die Ware wird in derselben Transaktion als Verkauf (Referenz `VK-…`) abgebucht; zu wenig Bestand bricht den Verkauf ab. Kasse und Verkauf sperren die Kassenzeile (`FOR UPDATE`), damit Verkauf und Abschluss nicht kollidieren.
- Storno nur solange die Kasse offen ist, mit Grund; die Ware wird gegengebucht. Verkaufsbuchungen lassen sich im Lager nicht stornieren.
- Kassenabschluss: gezähltes Bargeld gegen Soll (Wechselgeld + Barverkäufe). Umsatz und eine eventuelle Differenz werden als `FinanceTransaction` (Kostenstelle „Theke“, mit Veranstaltung) gebucht und sind nicht von Hand löschbar. Danach ist die Kasse gesperrt.
- `/finanzen`: Monatsübersicht (Einnahmen, Ausgaben, Ergebnis, Gesamtstand), Auswertung nach Kostenstelle, eigene Buchungen anlegen/löschen, Kassenabschlüsse und verkaufte Artikel des Monats.
- Hinweis auf der Theke: interne Erfassung, keine zertifizierte Registrierkasse.

## Phase 7 – Erweiterungen

In-App-Mitteilungen aus Geschäftsvorgängen, Präferenzen, Push-/E-Mail-Erweiterung, Berichte, Zeitraumfilter, Exporte, Barcode-/Kamerafunktionen und PWA-Ausbau. Externe Versanddienste optional und austauschbar halten.

Jede Phase wird zuerst vollständig mit echten Abläufen und Berechtigungs-/Nebenläufigkeitstests abgenommen. Erst dann folgt die nächste. Keine bezahlten Ressourcen ohne ausdrücklichen Auftrag.
