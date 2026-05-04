/** Macht Segment-Zeilen in einer HLS-Playlist zu absoluten API-Pfaden. */
export function rewriteHlsPlaylist(body: string, apiBase: string): string {
  return body
    .split("\n")
    .map((line) => {
      const t = line.trim();
      if (!t || t.startsWith("#")) {
        return line;
      }
      if (t.startsWith("http://") || t.startsWith("https://")) {
        return line;
      }
      const pathOnly = t.split("?")[0] ?? t;
      const seg = pathOnly.includes("/") ? pathOnly.split("/").pop() ?? pathOnly : pathOnly;
      return `${apiBase}/${seg}`;
    })
    .join("\n");
}
