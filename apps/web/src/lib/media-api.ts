import { env } from "@nook/env/web";
import type { MediaDetailDto, MediaListResponse } from "@nook/types";

function apiBase(): string {
  return env.VITE_SERVER_URL.replace(/\/$/, "");
}

async function readError(res: Response): Promise<string> {
  const text = await res.text();
  try {
    const j = JSON.parse(text) as { error?: string };
    if (j.error) {
      return j.error;
    }
  } catch {
    /* ignore */
  }
  return text || `HTTP ${res.status}`;
}

async function parseJson<T>(res: Response): Promise<T> {
  if (!res.ok) {
    throw new Error(await readError(res));
  }
  return res.json() as Promise<T>;
}

export async function fetchMediaList(): Promise<MediaListResponse> {
  const res = await fetch(`${apiBase()}/api/media`, { credentials: "include" });
  return parseJson(res);
}

export async function fetchMediaDetail(id: string): Promise<MediaDetailDto> {
  const res = await fetch(`${apiBase()}/api/media/${id}`, {
    credentials: "include",
  });
  return parseJson(res);
}

export function mediaStreamUrl(id: string): string {
  return `${apiBase()}/api/media/${id}/stream`;
}

/** HLS-Master-Playlist (nur sinnvoll bei deliveryMode HLS). */
export function mediaHlsMasterUrl(id: string): string {
  return `${apiBase()}/api/media/${id}/hls/master.m3u8`;
}

export async function uploadMedia(form: FormData): Promise<MediaDetailDto> {
  const res = await fetch(`${apiBase()}/api/media`, {
    method: "POST",
    body: form,
    credentials: "include",
  });
  return parseJson(res);
}

export async function deleteMedia(id: string): Promise<void> {
  const res = await fetch(`${apiBase()}/api/media/${id}`, {
    method: "DELETE",
    credentials: "include",
  });
  if (res.status === 204 || res.ok) {
    return;
  }
  throw new Error(await readError(res));
}
