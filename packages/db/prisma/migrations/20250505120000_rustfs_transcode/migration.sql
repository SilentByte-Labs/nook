-- AlterTable: von lokalem storageKey zu S3 sourceObjectKey + Transcoding
ALTER TABLE "media" RENAME COLUMN "storageKey" TO "sourceObjectKey";

CREATE TYPE "TranscodeStatus" AS ENUM ('PENDING', 'PROCESSING', 'READY', 'FAILED');
CREATE TYPE "DeliveryMode" AS ENUM ('AV1_PROGRESSIVE', 'HLS_H264');

ALTER TABLE "media" ADD COLUMN "transcodeStatus" "TranscodeStatus" NOT NULL DEFAULT 'PENDING';
ALTER TABLE "media" ADD COLUMN "deliveryMode" "DeliveryMode";
ALTER TABLE "media" ADD COLUMN "playbackMeta" JSONB;
ALTER TABLE "media" ADD COLUMN "transcodeError" TEXT;
