/** BullMQ-Queue-Name (Server + Worker). */
export const TRANSCODE_QUEUE_NAME = "transcode" as const;

export type TranscodeJobPayload = {
  mediaId: string;
};

export type PlaybackMetaAv1 = {
  type: "av1";
  objectKey: string;
};

export type PlaybackMetaHls = {
  type: "hls";
  prefix: string;
  masterKey: string;
  /** Alle Keys im Bucket für Löschen / Referenz */
  objectKeys: string[];
};

export type PlaybackMeta = PlaybackMetaAv1 | PlaybackMetaHls;

export type TranscodeStatusDto =
  | "PENDING"
  | "PROCESSING"
  | "READY"
  | "FAILED";

export type DeliveryModeDto = "AV1_PROGRESSIVE" | "HLS_H264";
