import "dotenv/config";
import { createEnv } from "@t3-oss/env-core";
import { z } from "zod";

export const env = createEnv({
  server: {
    DATABASE_URL: z.string().min(1),
    BETTER_AUTH_SECRET: z.string().min(32),
    BETTER_AUTH_URL: z.url(),
    CORS_ORIGIN: z.url(),
    NODE_ENV: z.enum(["development", "production", "test"]).default("development"),
    /** Absoluter Pfad zum Medien-Speicher (Video-Dateien). */
    MEDIA_ROOT: z.string().min(1),
    /** Maximale Upload-Größe pro Datei in Bytes (Standard: 10 GiB). */
    MAX_UPLOAD_BYTES: z.coerce
      .number()
      .int()
      .positive()
      .default(10 * 1024 * 1024 * 1024),
  },
  runtimeEnv: process.env,
  emptyStringAsUndefined: true,
});
