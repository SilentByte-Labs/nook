import { parseHttpRange } from "./http-range";

/**
 * HTTP Range / vollständige Antwort für einen Blob (inkl. Bun `S3File`).
 */
export function streamBlobResponse(
  blob: Blob,
  mimeType: string,
  rangeHeader: string | undefined,
  sendBody: boolean,
): Response {
  const size = blob.size;
  const baseHeaders = new Headers({
    "Accept-Ranges": "bytes",
    "Content-Type": mimeType,
  });

  if (!sendBody) {
    baseHeaders.set("Content-Length", String(size));
    return new Response(null, { status: 200, headers: baseHeaders });
  }

  const parsed = parseHttpRange(rangeHeader, size);

  if (parsed === null) {
    baseHeaders.set("Content-Length", String(size));
    return new Response(blob.stream(), { status: 200, headers: baseHeaders });
  }

  const { start, end } = parsed;
  if (start >= size) {
    return new Response(null, {
      status: 416,
      headers: {
        "Content-Range": `bytes */${size}`,
      },
    });
  }

  const chunk = blob.slice(start, end + 1);
  baseHeaders.set("Content-Length", String(end - start + 1));
  baseHeaders.set("Content-Range", `bytes ${start}-${end}/${size}`);

  return new Response(chunk.stream(), { status: 206, headers: baseHeaders });
}
