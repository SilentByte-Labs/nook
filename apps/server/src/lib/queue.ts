import { env } from "@nook/env/server";
import type { TranscodeJobPayload } from "@nook/types";
import { TRANSCODE_QUEUE_NAME } from "@nook/types";
import { Queue } from "bullmq";
import Redis from "ioredis";

const connection = new Redis(env.REDIS_URL, {
  maxRetriesPerRequest: null,
});

export const transcodeQueue = new Queue<TranscodeJobPayload>(
  TRANSCODE_QUEUE_NAME,
  { connection },
);
