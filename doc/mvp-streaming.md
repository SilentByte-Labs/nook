# MVP: Video-Streaming mit RustFS (S3) und Transcoding

## Überblick

Uploads gehen in einen **S3-kompatiblen** Bucket (z. B. **RustFS**) unter `originals/…`. Ein **BullMQ**-Job (Redis) startet den **`@nook/transcode-worker`**, der mit **FFmpeg** bevorzugt **AV1** (`libsvtav1`) erzeugt; scheitert das, folgt **HLS** (fMP4, **H.264** + AAC). Metadaten und Status liegen in PostgreSQL (`Media`: `transcodeStatus`, `deliveryMode`, `playbackMeta`).

Die API nutzt **Buns `S3Client`** (kein AWS SDK) für Upload, Delete und Range-Streaming über `S3File` (Blob-API).

## Architektur

| Komponente | Rolle |
|------------|--------|
| `apps/server` | Hono: Upload zu S3, BullMQ enqueue, authentifizierte Streams / HLS-Manifest & Segmente |
| `@nook/storage` | Gemeinsamer Zugriff auf `S3Client` / `s3File()` |
| `@nook/transcode-worker` | BullMQ-Consumer: Download Original → FFmpeg → Upload transcodierte Objekte → Prisma-Update |
| `packages/db` | Prisma `Media` inkl. Enums `TranscodeStatus`, `DeliveryMode` |
| `packages/env` | S3-, Redis- und optionale Temp-Pfad-Variablen |
| `@nook/types` | DTOs + `TRANSCODE_QUEUE_NAME` |
| `apps/web` | `/library`, `/watch/:id`, **hls.js** für HLS, Polling bis `READY` |

## Datenmodell (`media`)

- `sourceObjectKey`: Original im Bucket
- `transcodeStatus`: `PENDING` → `PROCESSING` → `READY` | `FAILED`
- `deliveryMode`: `AV1_PROGRESSIVE` | `HLS_H264` (wenn `READY`)
- `playbackMeta` (JSON): `{ type: 'av1', objectKey }` oder `{ type: 'hls', prefix, masterKey, objectKeys[] }`
- `transcodeError`: bei `FAILED`

## API (Session erforderlich)

| Methode | Pfad | Beschreibung |
|---------|------|----------------|
| `GET` | `/api/media` | Liste inkl. `transcodeStatus` |
| `POST` | `/api/media` | multipart → S3 + Queue-Job |
| `GET` | `/api/media/:id` | Detail inkl. `playback`, Fehler, Status |
| `DELETE` | `/api/media/:id` | DB + alle bekannten S3-Keys |
| `GET` | `/api/media/:id/stream` | Nur AV1-Progressive (`READY`), Range möglich |
| `GET` | `/api/media/:id/hls/:filename` | HLS: `master.m3u8` (Zeilen rewrite auf API-URLs), Segmente mit Range |
| `HEAD` | … | analog ohne Body wo implementiert |

## Migrationen

- `20250504120000_add_media` — initiale `media`-Tabelle  
- `20250505120000_rustfs_transcode` — Umbenennung `storageKey` → `sourceObjectKey`, Enums, JSON-Felder  

```bash
pnpm db:migrate
```

## MVP-Grenzen

- Kein DASH; ein HLS-Master.
- Keine GPU-Pipeline im Worker-Skript (nur FFmpeg-Encoder wie vorhanden).
- Lokales Redis erforderlich für BullMQ.
