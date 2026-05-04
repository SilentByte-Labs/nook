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
};

export type MediaDetailDto = MediaListItemDto & {
  userId: string;
  originalFilename: string;
  durationSec: number | null;
  updatedAt: string;
};

export type MediaListResponse = {
  items: MediaListItemDto[];
};

export type MediaUploadErrorResponse = {
  error: string;
};
