import prisma from "@nook/db";
import { env } from "@nook/env/server";
import type { MediaDetailDto, MediaListItemDto, MediaListResponse } from "@nook/types";
import { mkdir, unlink } from "node:fs/promises";
import { randomUUID } from "node:crypto";
import path from "node:path";
import { Hono } from "hono";

import { parseHttpRange } from "../lib/http-range";
import { absoluteMediaPath } from "../lib/media-path";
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

function toListItem(row: {
  id: string;
  title: string;
  description: string | null;
  mimeType: string;
  sizeBytes: bigint;
  createdAt: Date;
}): MediaListItemDto {
  return {
    id: row.id,
    title: row.title,
    description: row.description,
    mimeType: row.mimeType,
    sizeBytes: row.sizeBytes.toString(),
    createdAt: row.createdAt.toISOString(),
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
}): MediaDetailDto {
  return {
    ...toListItem(row),
    userId: row.userId,
    originalFilename: row.originalFilename,
    durationSec: row.durationSec,
    updatedAt: row.updatedAt.toISOString(),
  };
}

async function streamResponse(
  absolutePath: string,
  mimeType: string,
  rangeHeader: string | undefined,
  sendBody: boolean,
): Promise<Response> {
  const file = Bun.file(absolutePath);
  const exists = await file.exists();
  if (!exists) {
    return new Response(null, { status: 404 });
  }

  const size = file.size;
  const baseHeaders = new Headers({
    "Accept-Ranges": "bytes",
    "Content-Type": mimeType,
  });

  if (!sendBody) {
    baseHeaders.set("Content-Length", String(size));
    return new Response(null, { status: 200, headers: baseHeaders });
  }

  const parsed = parseHttpRange(rangeHeader, size);

  if (parsed === null) {
    baseHeaders.set("Content-Length", String(size));
    return new Response(file.stream(), { status: 200, headers: baseHeaders });
  }

  const { start, end } = parsed;
  if (start >= size) {
    return new Response(null, {
      status: 416,
      headers: {
        "Content-Range": `bytes */${size}`,
      },
    });
  }

  const chunk = file.slice(start, end + 1);
  baseHeaders.set("Content-Length", String(end - start + 1));
  baseHeaders.set("Content-Range", `bytes ${start}-${end}/${size}`);

  return new Response(chunk.stream(), { status: 206, headers: baseHeaders });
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
  const storageKey = path.posix.join(user.id, `${id}${ext}`);

  const root = path.resolve(env.MEDIA_ROOT);
  await mkdir(root, { recursive: true });
  const absPath = absoluteMediaPath(storageKey);
  await mkdir(path.dirname(absPath), { recursive: true });

  await Bun.write(absPath, fileEntry);

  let row;
  try {
    row = await prisma.media.create({
      data: {
        id,
        userId: user.id,
        title,
        description,
        storageKey,
        mimeType:
          mimeType && mimeType !== "application/octet-stream"
            ? mimeType
            : `video/${ext.slice(1)}`,
        sizeBytes: BigInt(fileEntry.size),
        originalFilename,
      },
    });
  } catch (err) {
    await unlink(absPath).catch(() => {});
    throw err;
  }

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

  let absPath: string;
  try {
    absPath = absoluteMediaPath(row.storageKey);
  } catch {
    return c.json({ error: "Invalid storage" }, 500);
  }

  const res = await streamResponse(
    absPath,
    row.mimeType,
    c.req.header("range"),
    true,
  );
  if (res.status === 404) {
    return c.json({ error: "File missing" }, 404);
  }
  return res;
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

  let absPath: string;
  try {
    absPath = absoluteMediaPath(row.storageKey);
  } catch {
    return c.body(null, 500);
  }

  return streamResponse(absPath, row.mimeType, undefined, false);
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

  let absPath: string;
  try {
    absPath = absoluteMediaPath(row.storageKey);
  } catch {
    await prisma.media.delete({ where: { id: row.id } });
    return c.body(null, 204);
  }

  await prisma.media.delete({ where: { id: row.id } });
  await unlink(absPath).catch(() => {});

  return c.body(null, 204);
});
