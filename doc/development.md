# Entwicklung: Video-MVP

## Voraussetzungen

- PostgreSQL erreichbar
- `pnpm install` im Repo-Root

## Umgebung Server (`apps/server/.env`)

Orientierung an `apps/server/.env.example`. Pflichtvariablen u. a.:

| Variable | Bedeutung |
|----------|-----------|
| `DATABASE_URL` | PostgreSQL-Connection-String |
| `BETTER_AUTH_SECRET` | ≥ 32 Zeichen |
| `BETTER_AUTH_URL` | Basis-URL der API (z. B. `http://localhost:3000`) |
| `CORS_ORIGIN` | Origin der Web-App, **exakt** wie im Browser (z. B. `http://localhost:5173`) |
| `MEDIA_ROOT` | Absoluter Pfad zu einem Verzeichnis für Videodateien (Server legt Unterordner an) |

Optional: `MAX_UPLOAD_BYTES` (Integer, Bytes). Ohne Setzen gilt der Standard im Code (10 GiB).

## Web (`apps/web`)

`VITE_SERVER_URL` (in `@nook/env/web`) muss zur API zeigen, typischerweise `http://localhost:3000`. Für Cookies/CORS muss `CORS_ORIGIN` der Web-Origin entsprechen.

## Datenbank

Schema anwenden:

```bash
pnpm db:migrate
```

oder (nur Entwicklung, ohne Migrations-Historie):

```bash
pnpm db:push
```

## Server & Web starten

```bash
pnpm dev:server
pnpm dev:web
```

Oder parallel: `pnpm dev` (alle Workspaces mit `dev`-Skript).

## Mediathek im Browser

1. Registrieren / Anmelden (Better Auth).
2. `/library`: Upload und Liste.
3. „Abspielen“ → `/watch/:id`: Stream-URL ist `/api/media/:id/stream` (mit Session-Cookie).

## Upload-Limits

Sehr große Dateien können von **Reverse-Proxies** (nginx, Caddy) oder **Client-Timeouts** begrenzt sein — in Produktion Limits und Timeouts dort anheben. Bun/Hono: bei Bedarf Body-Limits prüfen.

## Tauri / Desktop

`VITE_SERVER_URL` muss weiterhin die erreichbare API angeben (oft dieselbe wie im Browser).
