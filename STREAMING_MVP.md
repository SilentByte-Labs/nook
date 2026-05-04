# Streaming-MVP (RustFS + Transcoding)

Kurz: Original landet in **S3-kompatiblen Storage** (z. B. **RustFS**), Transcoding läuft asynchron über **BullMQ** + **`@nook/transcode-worker`** (FFmpeg: **AV1** bevorzugt, sonst **HLS / H.264**). Wiedergabe: **AV1** über `/api/media/:id/stream`, **HLS** über hls.js und `/api/media/:id/hls/…`.

**Details:** [doc/mvp-streaming.md](doc/mvp-streaming.md)  
**Setup (Env, Redis, ffmpeg):** [doc/development.md](doc/development.md)
