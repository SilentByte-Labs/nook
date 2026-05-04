/**
 * Parst einen einzelnen `Range: bytes=…`-Header (kein Multipart-Range).
 *
 * @returns `null` → gesamte Datei senden; sonst inklusive Bytegrenzen.
 */
export function parseHttpRange(
  rangeHeader: string | undefined,
  fileSize: number,
): { start: number; end: number } | null {
  if (!rangeHeader?.startsWith("bytes=")) {
    return null;
  }

  const part = rangeHeader.split(",")[0]?.trim();
  if (!part) {
    return null;
  }

  const spec = part.slice("bytes=".length);
  const dash = spec.indexOf("-");
  if (dash < 0) {
    return null;
  }

  const startStr = spec.slice(0, dash);
  const endStr = spec.slice(dash + 1);

  if (startStr === "" && endStr !== "") {
    const suffix = Number.parseInt(endStr, 10);
    if (Number.isNaN(suffix) || suffix <= 0) {
      return null;
    }
    const start = Math.max(0, fileSize - suffix);
    return { start, end: fileSize - 1 };
  }

  if (startStr !== "" && endStr === "") {
    const start = Number.parseInt(startStr, 10);
    if (Number.isNaN(start) || start < 0) {
      return null;
    }
    return { start, end: fileSize - 1 };
  }

  if (startStr !== "" && endStr !== "") {
    const start = Number.parseInt(startStr, 10);
    const end = Number.parseInt(endStr, 10);
    if (Number.isNaN(start) || Number.isNaN(end) || start > end || start < 0) {
      return null;
    }
    return { start, end: Math.min(end, fileSize - 1) };
  }

  return null;
}
