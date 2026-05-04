import prisma from "@nook/db";
import { DeliveryMode, TranscodeStatus } from "@nook/db/enums";
import { env } from "@nook/env/server";
import { s3File } from "@nook/storage";
import type { TranscodeJobPayload } from "@nook/types";
import { TRANSCODE_QUEUE_NAME } from "@nook/types";
import { Worker } from "bullmq";
import { existsSync } from "node:fs";
import { mkdir, mkdtemp, readdir, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { extname, join } from "node:path";
import Redis from "ioredis";

const connection = new Redis(env.REDIS_URL, {
  maxRetriesPerRequest: null,
});

async function ffprobeDurationSeconds(inputPath: string): Promise<number | null> {
  const proc = Bun.spawn(
    [
      "ffprobe",
      "-v",
      "error",
      "-show_entries",
      "format=duration",
      "-of",
      "default=noprint_wrappers=1:nokey=1",
      inputPath,
    ],
    { stdout: "pipe", stderr: "pipe" },
  );
  const code = await proc.exited;
  if (code !== 0) {
    return null;
  }
  const out = await new Response(proc.stdout).text();
  const n = Number.parseFloat(out.trim());
  return Number.isFinite(n) ? Math.round(n) : null;
}

async function runFfmpeg(args: string[]): Promise<number> {
  const proc = Bun.spawn(["ffmpeg", ...args], {
    stdout: "ignore",
    stderr: "ignore",
  });
  return proc.exited;
}

async function tryAv1(inputPath: string, outputPath: string): Promise<boolean> {
  const code = await runFfmpeg([
    "-hide_banner",
    "-y",
    "-i",
    inputPath,
    "-c:v",
    "libsvtav1",
    "-preset",
    "8",
    "-crf",
    "32",
    "-c:a",
    "aac",
    "-b:a",
    "128k",
    outputPath,
  ]);
  return code === 0 && existsSync(outputPath);
}

async function runHls(inputPath: string, playlistOut: string): Promise<boolean> {
  const code = await runFfmpeg([
    "-hide_banner",
    "-y",
    "-i",
    inputPath,
    "-c:v",
    "libx264",
    "-preset",
    "fast",
    "-crf",
    "23",
    "-c:a",
    "aac",
    "-b:a",
    "128k",
    "-f",
    "hls",
    "-hls_time",
    "6",
    "-hls_playlist_type",
    "vod",
    "-hls_segment_type",
    "fmp4",
    "-hls_segment_filename",
    "segment_%03d.m4s",
    "-hls_fmp4_init_filename",
    "init.mp4",
    playlistOut,
  ]);
  return code === 0;
}

async function processJob(data: TranscodeJobPayload): Promise<void> {
  const row = await prisma.media.findUnique({ where: { id: data.mediaId } });
  if (!row) {
    return;
  }

  await prisma.media.update({
    where: { id: row.id },
    data: {
      transcodeStatus: TranscodeStatus.PROCESSING,
      transcodeError: null,
    },
  });

  const tmpRoot = env.TRANSCODE_TEMP_DIR ?? tmpdir();
  const workDir = await mkdtemp(join(tmpRoot, "nook-td-"));

  try {
    const ext = extname(row.originalFilename) || ".mp4";
    const localIn = join(workDir, `source${ext}`);
    const srcBlob = s3File(row.sourceObjectKey);
    const buf = await srcBlob.arrayBuffer();
    await Bun.write(localIn, buf);

    const durationSec = await ffprobeDurationSeconds(localIn);

    const av1Local = join(workDir, "av1.mp4");
    const av1Ok = await tryAv1(localIn, av1Local);

    if (av1Ok) {
      const objectKey = `transcoded/${row.id}/av1.mp4`;
      await Bun.write(s3File(objectKey), Bun.file(av1Local));
      await prisma.media.update({
        where: { id: row.id },
        data: {
          transcodeStatus: TranscodeStatus.READY,
          deliveryMode: DeliveryMode.AV1_PROGRESSIVE,
          durationSec,
          playbackMeta: {
            type: "av1",
            objectKey,
          },
        },
      });
      return;
    }

    const hlsDir = join(workDir, "hls");
    await mkdir(hlsDir, { recursive: true });
    const playlistPath = join(hlsDir, "master.m3u8");
    const hlsOk = await runHls(localIn, playlistPath);

    if (!hlsOk) {
      throw new Error("FFmpeg konnte weder AV1 noch HLS erzeugen (ffmpeg im PATH?).");
    }

    const names = await readdir(hlsDir);
    const prefix = `transcoded/${row.id}/hls/`;
    const objectKeys: string[] = [];

    for (const name of names) {
      const key = `${prefix}${name}`;
      await Bun.write(s3File(key), Bun.file(join(hlsDir, name)));
      objectKeys.push(key);
    }

    const masterKey = `${prefix}master.m3u8`;

    await prisma.media.update({
      where: { id: row.id },
      data: {
        transcodeStatus: TranscodeStatus.READY,
        deliveryMode: DeliveryMode.HLS_H264,
        durationSec,
        playbackMeta: {
          type: "hls",
          prefix,
          masterKey,
          objectKeys,
        },
      },
    });
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    await prisma.media.update({
      where: { id: row.id },
      data: {
        transcodeStatus: TranscodeStatus.FAILED,
        transcodeError: msg,
      },
    });
  } finally {
    await rm(workDir, { recursive: true, force: true }).catch(() => {});
  }
}

new Worker<TranscodeJobPayload>(
  TRANSCODE_QUEUE_NAME,
  async (job) => {
    await processJob(job.data);
  },
  { connection, concurrency: 1 },
);

console.log(`[transcode-worker] queue=${TRANSCODE_QUEUE_NAME} redis=${env.REDIS_URL}`);
