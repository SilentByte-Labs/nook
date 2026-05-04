import prisma from "@nook/db";
import { DeliveryMode, TranscodeStatus } from "@nook/db/enums";
import { env } from "@nook/env/server";
import { s3File } from "@nook/storage";
import type {
  MediaDetailDto,
  MediaListItemDto,
  MediaListResponse,
  PlaybackMeta,
  TranscodeJobPayload,
} from "@nook/types";
import { randomUUID } from "node:crypto";
import path from "node:path";
import { Hono } from "hono";

import { rewriteHlsPlaylist } from "../lib/hls-playlist";
import { transcodeQueue } from "../lib/queue";
import { streamBlobResponse } from "../lib/stream-blob";
import { requireUser } from "../middleware/require-user";

const VIDEO_EXTENSIONS = new Set([".mp4", ".webm", ".mkv", ".mov", ".m4v"]);
const ALLOWED_MIME = new Set([
  "video/mp4",
  "video/webm",
  "video/quicktime",
  "video/x-matroska",
  "video/x-msvideo",
]);

function extensionFromFilename(filename: string): string {
  const ext = path.extname(filename).toLowerCase();
  return ext || ".mp4";
}

function isAllowedVideo(mimeType: string, ext: string): boolean {
  if (ALLOWED_MIME.has(mimeType)) {
    return true;
  }
  if (!mimeType || mimeType === "application/octet-stream") {
    return VIDEO_EXTENSIONS.has(ext.toLowerCase());
  }
  return mimeType.startsWith("video/");
}

function parsePlayback(
  status: TranscodeStatus,
  meta: unknown,
): PlaybackMeta | null {
  if (status !== TranscodeStatus.READY || meta === null || meta === undefined) {
    return null;
  }
  return meta as PlaybackMeta;
}

function toListItem(row: {
  id: string;
  title: string;
  description: string | null;
  mimeType: string;
  sizeBytes: bigint;
  createdAt: Date;
  transcodeStatus: TranscodeStatus;
}): MediaListItemDto {
  return {
    id: row.id,
    title: row.title,
    description: row.description,
    mimeType: row.mimeType,
    sizeBytes: row.sizeBytes.toString(),
    createdAt: row.createdAt.toISOString(),
    transcodeStatus: row.transcodeStatus,
  };
}

function toDetail(row: {
  id: string;
  userId: string;
  title: string;
  description: string | null;
  mimeType: string;
  sizeBytes: bigint;
  originalFilename: string;
  durationSec: number | null;
  createdAt: Date;
  updatedAt: Date;
  transcodeStatus: TranscodeStatus;
  deliveryMode: DeliveryMode | null;
  playbackMeta: unknown;
  transcodeError: string | null;
}): MediaDetailDto {
  return {
    ...toListItem(row),
    userId: row.userId,
    originalFilename: row.originalFilename,
    durationSec: row.durationSec,
    updatedAt: row.updatedAt.toISOString(),
    deliveryMode: row.deliveryMode,
    transcodeError: row.transcodeError,
    playback: parsePlayback(row.transcodeStatus, row.playbackMeta),
  };
}

function mimeForHlsFile(filename: string): string {
  const lower = filename.toLowerCase();
  if (lower.endsWith(".m3u8")) {
    return "application/vnd.apple.mpegurl";
  }
  if (lower.endsWith(".m4s") || lower.endsWith(".mp4")) {
    return "video/mp4";
  }
  return "application/octet-stream";
}

export const mediaRoutes = new Hono();

mediaRoutes.use("*", requireUser);

mediaRoutes.get("/", async (c) => {
  const user = c.get("user");
  const rows = await prisma.media.findMany({
    where: { userId: user.id },
    orderBy: { createdAt: "desc" },
  });

  const body: MediaListResponse = {
    items: rows.map(toListItem),
  };
  return c.json(body);
});

mediaRoutes.post("/", async (c) => {
  const user = c.get("user");

  let formData: FormData;
  try {
    formData = await c.req.formData();
  } catch {
    return c.json({ error: "Invalid form data" }, 400);
  }

  const titleRaw = formData.get("title");
  const title = typeof titleRaw === "string" ? titleRaw.trim() : "";
  if (!title) {
    return c.json({ error: "title is required" }, 400);
  }

  const descriptionRaw = formData.get("description");
  const description =
    typeof descriptionRaw === "string" && descriptionRaw.trim() !== ""
      ? descriptionRaw.trim()
      : null;

  const fileEntry = formData.get("file");
  if (!(fileEntry instanceof File)) {
    return c.json({ error: "file is required" }, 400);
  }

  if (fileEntry.size > env.MAX_UPLOAD_BYTES) {
    return c.json({ error: "File too large" }, 413);
  }

  const originalFilename = fileEntry.name || "video.bin";
  const ext = extensionFromFilename(originalFilename);
  const mimeType = fileEntry.type || "application/octet-stream";

  if (!isAllowedVideo(mimeType, ext)) {
    return c.json({ error: "Unsupported video type" }, 415);
  }

  const id = randomUUID();
  const sourceObjectKey = path.posix.join(
    "originals",
    user.id,
    id,
    `source${ext}`,
  );

  await Bun.write(
    s3File(sourceObjectKey),
    fileEntry,
  );

  const resolvedMime =
    mimeType && mimeType !== "application/octet-stream"
      ? mimeType
      : `video/${ext.slice(1)}`;

  const row = await prisma.media.create({
    data: {
      id,
      userId: user.id,
      title,
      description,
      sourceObjectKey,
      mimeType: resolvedMime,
      sizeBytes: BigInt(fileEntry.size),
      originalFilename,
      transcodeStatus: TranscodeStatus.PENDING,
    },
  });

  const payload: TranscodeJobPayload = { mediaId: id };
  await transcodeQueue.add("transcode", payload);

  return c.json(toDetail(row), 201);
});

mediaRoutes.get("/:id/stream", async (c) => {
  const user = c.get("user");
  const id = c.req.param("id");
  const row = await prisma.media.findFirst({
    where: { id, userId: user.id },
  });
  if (!row) {
    return c.json({ error: "Not found" }, 404);
  }

  if (row.transcodeStatus !== TranscodeStatus.READY) {
    return c.json(
      {
        error: "Playback not ready",
        transcodeStatus: row.transcodeStatus,
      },
      409,
    );
  }

  if (
    row.deliveryMode !== DeliveryMode.AV1_PROGRESSIVE ||
    !row.playbackMeta ||
    (row.playbackMeta as PlaybackMeta).type !== "av1"
  ) {
    return c.json({ error: "Use HLS endpoint for this asset" }, 404);
  }

  const key = (row.playbackMeta as PlaybackMeta & { type: "av1" }).objectKey;
  const blob = s3File(key);
  const exists = await blob.exists();
  if (!exists) {
    return c.json({ error: "Object missing" }, 404);
  }

  return streamBlobResponse(
    blob,
    "video/mp4",
    c.req.header("range"),
    true,
  );
});

mediaRoutes.on("HEAD", "/:id/stream", async (c) => {
  const user = c.get("user");
  const id = c.req.param("id");
  const row = await prisma.media.findFirst({
    where: { id, userId: user.id },
  });
  if (!row) {
    return c.body(null, 404);
  }

  if (row.transcodeStatus !== TranscodeStatus.READY) {
    return c.body(null, 409);
  }

  if (
    row.deliveryMode !== DeliveryMode.AV1_PROGRESSIVE ||
    !row.playbackMeta ||
    (row.playbackMeta as PlaybackMeta).type !== "av1"
  ) {
    return c.body(null, 404);
  }

  const key = (row.playbackMeta as PlaybackMeta & { type: "av1" }).objectKey;
  const blob = s3File(key);
  const exists = await blob.exists();
  if (!exists) {
    return c.body(null, 404);
  }

  return streamBlobResponse(blob, "video/mp4", undefined, false);
});

mediaRoutes.get("/:id/hls/:filename", async (c) => {
  const user = c.get("user");
  const id = c.req.param("id");
  const filename = c.req.param("filename");

  const row = await prisma.media.findFirst({
    where: { id, userId: user.id },
  });
  if (!row) {
    return c.json({ error: "Not found" }, 404);
  }

  if (row.transcodeStatus !== TranscodeStatus.READY) {
    return c.json({ error: "Playback not ready", transcodeStatus: row.transcodeStatus }, 409);
  }

  if (
    row.deliveryMode !== DeliveryMode.HLS_H264 ||
    !row.playbackMeta ||
    (row.playbackMeta as PlaybackMeta).type !== "hls"
  ) {
    return c.json({ error: "Not found" }, 404);
  }

  const meta = row.playbackMeta as PlaybackMeta & { type: "hls" };
  const objectKey = `${meta.prefix}${filename}`;
  const blob = s3File(objectKey);
  const exists = await blob.exists();
  if (!exists) {
    return c.json({ error: "Not found" }, 404);
  }

  const mime = mimeForHlsFile(filename);

  if (filename.endsWith(".m3u8")) {
    const body = await blob.text();
    const url = new URL(c.req.url);
    const apiBase = `${url.origin}/api/media/${id}/hls`;
    const rewritten = rewriteHlsPlaylist(body, apiBase);
    return c.body(rewritten, 200, {
      "Content-Type": mime,
      "Cache-Control": "no-store",
    });
  }

  return streamBlobResponse(blob, mime, c.req.header("range"), true);
});

mediaRoutes.on("HEAD", "/:id/hls/:filename", async (c) => {
  const user = c.get("user");
  const id = c.req.param("id");
  const filename = c.req.param("filename");

  const row = await prisma.media.findFirst({
    where: { id, userId: user.id },
  });
  if (!row) {
    return c.body(null, 404);
  }

  if (row.transcodeStatus !== TranscodeStatus.READY) {
    return c.body(null, 409);
  }

  if (
    row.deliveryMode !== DeliveryMode.HLS_H264 ||
    !row.playbackMeta ||
    (row.playbackMeta as PlaybackMeta).type !== "hls"
  ) {
    return c.body(null, 404);
  }

  const meta = row.playbackMeta as PlaybackMeta & { type: "hls" };
  const objectKey = `${meta.prefix}${filename}`;
  const blob = s3File(objectKey);
  const exists = await blob.exists();
  if (!exists) {
    return c.body(null, 404);
  }

  const mime = mimeForHlsFile(filename);
  if (filename.endsWith(".m3u8")) {
    return c.body(null, 200, {
      "Content-Type": mime,
    });
  }

  return streamBlobResponse(blob, mime, undefined, false);
});

mediaRoutes.get("/:id", async (c) => {
  const user = c.get("user");
  const id = c.req.param("id");
  const row = await prisma.media.findFirst({
    where: { id, userId: user.id },
  });
  if (!row) {
    return c.json({ error: "Not found" }, 404);
  }
  return c.json(toDetail(row));
});

mediaRoutes.delete("/:id", async (c) => {
  const user = c.get("user");
  const id = c.req.param("id");
  const row = await prisma.media.findFirst({
    where: { id, userId: user.id },
  });
  if (!row) {
    return c.json({ error: "Not found" }, 404);
  }

  const keys = new Set<string>();
  keys.add(row.sourceObjectKey);
  const pb = row.playbackMeta as PlaybackMeta | null;
  if (pb?.type === "av1") {
    keys.add(pb.objectKey);
  }
  if (pb?.type === "hls") {
    for (const k of pb.objectKeys) {
      keys.add(k);
    }
  }

  await prisma.media.delete({ where: { id: row.id } });

  await Promise.all(
    [...keys].map(async (key) => {
      try {
        await s3File(key).delete();
      } catch {
        /* ignore */
      }
    }),
  );

  return c.body(null, 204);
});
