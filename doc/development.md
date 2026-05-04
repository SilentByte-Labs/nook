# Entwicklung: Video-MVP

## Voraussetzungen

- PostgreSQL erreichbar
- **RustFS** (oder anderen S3-kompatiblen Dienst) mit Bucket
- **Redis** für BullMQ (Transcoding)
- Auf der Maschine mit **`@nook/transcode-worker`**: **ffmpeg** und **ffprobe** im `PATH` (für AV1: `libsvtav1`; Fallback: H.264 + AAC → HLS fMP4)
- `pnpm install` im Repo-Root

## Umgebung Server (`apps/server/.env`)

Orientierung an [`apps/server/.env.example`](../apps/server/.env.example). Pflichtvariablen u. a.:

| Variable | Bedeutung |
|----------|-----------|
| `DATABASE_URL` | PostgreSQL-Connection-String |
| `BETTER_AUTH_SECRET` | ≥ 32 Zeichen |
| `BETTER_AUTH_URL` | Basis-URL der API (z. B. `http://localhost:3000`) |
| `CORS_ORIGIN` | Origin der Web-App, **exakt** wie im Browser (z. B. `http://localhost:5173`) |
| `S3_ENDPOINT` | Basis-URL des S3-API-Endpunkts (RustFS) |
| `S3_REGION` | Von RustFS/AWS erwartete Region |
| `S3_ACCESS_KEY` / `S3_SECRET_ACCESS_KEY` | Zugangsdaten |
| `S3_BUCKET` | Bucket-Name |
| `REDIS_URL` | Redis für BullMQ, z. B. `redis://127.0.0.1:6379` |

Optional: `TRANSCODE_TEMP_DIR`, `MAX_UPLOAD_BYTES` (Standard 10 GiB).

## Web (`apps/web`)

`VITE_SERVER_URL` (in `@nook/env/web`) muss zur API zeigen. Für Cookies/CORS muss `CORS_ORIGIN` der Web-Origin entsprechen.

## Datenbank

```bash
pnpm db:migrate
```

oder (nur Entwicklung): `pnpm db:push`

## Prozesse starten

**API:**

```bash
pnpm dev:server
```

**Transcode-Worker** (eigenes Terminal):

```bash
pnpm dev:worker
```

**Web:**

```bash
pnpm dev:web
```

`pnpm dev` startet alle Workspace-Packages mit `dev`-Skript — Worker und Web sind davon betroffen, sofern konfiguriert.

## Mediathek im Browser

1. Registrieren / Anmelden (Better Auth).
2. `/library`: Upload → Original landet in S3, Job in Redis → Worker transcodiert (AV1 oder HLS).
3. `/watch/:id`: Bei `READY` — AV1 über `/api/media/:id/stream`, HLS über **hls.js** und `/api/media/:id/hls/master.m3u8` (mit Credentials).

## Upload-Limits / Proxies

Große Dateien: ggf. Limits an Reverse-Proxy und Timeouts anheben. Bun schreibt große Uploads multipart nach S3.

## Tauri / Desktop

`VITE_SERVER_URL` muss die erreichbare API angeben.
