# TSV Vereinsmanager – Hinweise für Claude

Vereinsmanager der Handballabteilung (Mitglieder, Dienste, Hallenbewirtung). Next.js 16, React 19, TypeScript, Tailwind 4, Prisma 6 mit PostgreSQL. Live auf Render (Free), Datenbank bei Supabase. Kommunikation mit dem Nutzer auf Deutsch, in einfacher Sprache (kein Entwickler).

## Branches und Deploy

- **Live-Branch: `feat/render-supabase`.** Jeder Push dorthin wird nach erfolgreichen GitHub-Checks automatisch von Render bereitgestellt.
- `main` enthält nur die alte Aufgaben-App „Klar“ (GitHub Pages). **Nichts nach `main` pushen oder mergen.**
- GitHub-Repo: `Salty-dj/vereinsmanager` (früher `Meine-erste-pwa.`; GitHub leitet alte Links weiter).
- Der Nutzer arbeitet auch per Handy/Cloud am selben Repo. **Vor jeder Arbeit `git pull` auf dem Live-Branch.**

## Ablauf bei Änderungen

1. Änderung kurz zusammenfassen und vom Nutzer freigeben lassen, bevor gepusht wird.
2. Lokal prüfen: `npm run lint`, `npm run typecheck`, `npm test`, `npm run build` (vorher ggf. `npm run db:generate`).
3. Commit und Push auf `feat/render-supabase`, GitHub-Checks abwarten (`gh run list`), danach Render/`/api/health` prüfen.

## Datenbank (Supabase) – nur mit Freigabe

- Neue Migrationen liegen unter `prisma/migrations/`. Der Render-Start bricht ab, solange eine Migration aussteht.
- **Migrationen auf der Live-Datenbank nur nach ausdrücklicher Freigabe des Nutzers** ausführen (`npm run db:migrate`), vorher Sicherung. Ablauf: `docs/RENDER.md`, Abschnitt „Migrationen und erster Administrator“.
- Nie `migrate reset`, `docker compose down -v` oder Löschen fremder Tabellen.
- Supabase-Projekt: `vereinsmanager` (Ref `iqcttuuwoliwfqrsojgx`, Region eu-west-1). Render-Dienst: `vereinsmanager` (`srv-dbsddslg1s2s73esdho0`, https://vereinsmanager.onrender.com).
- Supabase- und Render-Connector **nur zum Nachsehen** (SELECT, Status, Logs). **Nie `apply_migration` oder DDL über den Supabase-Connector**: Prisma kennt solche Änderungen nicht, der Render-Start bricht dann ab. Datenänderungen über den Connector nur nach ausdrücklicher Freigabe.
- Nach einer Migration prüfen: `select migration_name from _prisma_migrations` muss alle Ordner unter `prisma/migrations/` enthalten.
- RLS ohne Policies auf allen Tabellen ist gewollt (siehe `docs/RENDER.md`), kein Fehler.
- Zugangsdaten (Supabase-URL mit Passwort) stehen nur in der lokalen `.env` bzw. im Render-Dashboard. Nie committen, nie im Chat ausgeben oder erfragen.

## Tests

- Unit-Tests: `npm test` (Vitest, ohne Datenbank).
- Integrationstests (`npm run test:integration`) brauchen eine eigene PostgreSQL-Datenbank mit Suffix `_test`. Lokal ist kein Docker installiert; sie laufen in GitHub Actions (`.github/workflows/ci.yml`).

## Umgebung (Windows-PC des Nutzers)

- Node 26 installiert, das Projekt erwartet Node 24 (funktioniert bisher). npm überspringt Install-Skripte; `npm run db:generate` nach `npm ci` ausführen.
- Weitere Doku: `README.md`, `docs/RENDER.md`, `docs/HALLENBEWIRTUNG.md`, `docs/ROADMAP.md`, `docs/OPERATIONS.md`.
