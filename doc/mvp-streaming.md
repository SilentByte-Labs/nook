# MVP: Lokales Video-Streaming („Netflix“ für eigene Dateien)

## Überblick

Videos werden per Browser auf den **Server** hochgeladen, als Dateien unter einem konfigurierbaren **`MEDIA_ROOT`** gespeichert und Metadaten in PostgreSQL (**Tabelle `media`**) abgelegt. Die Wiedergabe erfolgt über einen **HTTP-GET**-Endpoint mit **Byte-Range-Unterstützung** (`206 Partial Content`), damit der Browser `<video>` scrubben und nahtlos streamen kann.

## Architektur

| Komponente | Rolle |
|------------|--------|
| `apps/server` | Hono-API: Upload (multipart), Liste, Detail, Löschen, Stream mit `Range` |
| `packages/db` | Prisma-Modell `Media`, Relation zu `User` |
| `packages/env` | `MEDIA_ROOT`, `MAX_UPLOAD_BYTES` (Server) |
| `@nook/types` | DTOs `MediaListItemDto`, `MediaDetailDto`, `MediaListResponse` |
| `apps/web` | Routen `/library`, `/watch/:id`, TanStack Query, `<video crossOrigin="use-credentials">` |

## Datenmodell (`media`)

- `userId`: Besitzer (Better Auth `User`)
- `storageKey`: relativer Pfad unter `MEDIA_ROOT` (POSIX-Pfadfragmente, keine Traversal-Zeichen)
- `mimeType`, `sizeBytes` (`BigInt` in DB; API als String), `originalFilename`
- `durationSec`: optional vorbereitet, im MVP nicht befüllt

## API (alle mit Session; ohne gültige Session → `401`)

| Methode | Pfad | Beschreibung |
|---------|------|----------------|
| `GET` | `/api/media` | Liste `{ items: MediaListItemDto[] }` |
| `POST` | `/api/media` | `multipart/form-data`: `title`, optional `description`, `file` |
| `GET` | `/api/media/:id` | JSON `MediaDetailDto` |
| `DELETE` | `/api/media/:id` | `204`, löscht DB + Datei |
| `GET` | `/api/media/:id/stream` | Videostream; Header `Accept-Ranges`, optional `Range` → `206` |
| `HEAD` | `/api/media/:id/stream` | wie GET ohne Body (Größe/Typ für Player) |

## Streaming-Verhalten

- Ohne `Range`: `200`, komplette Datei, `Content-Length` = Dateigröße.
- Mit `Range: bytes=start-end`: `206`, `Content-Range`, nur der angefragte Abschnitt.
- Ungeeignete Range → `416` mit `Content-Range: bytes */size`.

## MVP-Grenzen

- Kein Transcoding; empfohlen: MP4 (H.264/AAC) oder andere vom Browser direkt decodierbare Formate.
- Kein HLS/DASH, keine mehrstufigen Qualitäten.
- Nur Besitzer sieht/löscht eigene Einträge.

## Migration

SQL liegt unter `packages/db/prisma/migrations/20250504120000_add_media/migration.sql`. Einmal `pnpm db:migrate` oder bei Bedarf `pnpm db:push` aus dem Workspace ausführen (siehe [development.md](./development.md)).
