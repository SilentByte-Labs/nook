# Streaming-MVP (lokale Mediathek)

Kurzfassung: Videos werden auf dem Server unter `MEDIA_ROOT` gespeichert, Metadaten in PostgreSQL; Clients streamen über `/api/media/:id/stream` mit HTTP Range.

**Details und Architektur:** [doc/mvp-streaming.md](doc/mvp-streaming.md)  
**Setup (Env, DB, Dev-Server):** [doc/development.md](doc/development.md)
