import { env } from "@nook/env/server";
import { S3Client } from "bun";

let client: S3Client | null = null;

export function getS3Client(): S3Client {
  if (!client) {
    client = new S3Client({
      accessKeyId: env.S3_ACCESS_KEY,
      secretAccessKey: env.S3_SECRET_ACCESS_KEY,
      bucket: env.S3_BUCKET,
      endpoint: env.S3_ENDPOINT,
      region: env.S3_REGION,
    });
  }
  return client;
}

export function s3File(key: string) {
  return getS3Client().file(key);
}
