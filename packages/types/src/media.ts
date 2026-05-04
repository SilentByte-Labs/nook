import type {
  DeliveryModeDto,
  PlaybackMeta,
  TranscodeStatusDto,
} from "./transcode";

/**
 * Medien-API: gemeinsame DTOs für Server-JSON und Web-Client.
 * `sizeBytes` als String, weil JSON kein BigInt serialisiert.
 */
export type MediaListItemDto = {
  id: string;
  title: string;
  description: string | null;
  mimeType: string;
  sizeBytes: string;
  createdAt: string;
  transcodeStatus: TranscodeStatusDto;
};

export type MediaDetailDto = MediaListItemDto & {
  userId: string;
  originalFilename: string;
  durationSec: number | null;
  updatedAt: string;
  deliveryMode: DeliveryModeDto | null;
  transcodeError: string | null;
  /** Gesetzt wenn transcodeStatus === READY (Struktur je nach deliveryMode) */
  playback: PlaybackMeta | null;
};

export type MediaListResponse = {
  items: MediaListItemDto[];
};

export type MediaUploadErrorResponse = {
  error: string;
};
