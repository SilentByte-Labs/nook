/**
 * Gemeinsame Typen für Server, Web und Native.
 * Domain- und API-Typen hier ablegen und aus `@nook/types` importieren.
 */

export type {
  MediaDetailDto,
  MediaListItemDto,
  MediaListResponse,
  MediaUploadErrorResponse,
} from "./media";

/** Hilfstyp für markierte IDs (z. B. UserId), ohne Laufzeit-Overhead. */
export type Brand<T, B extends string> = T & { readonly __brand: B };
