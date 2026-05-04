import path from "node:path";

import { env } from "@nook/env/server";

/** Liefert absoluten Dateipfad zu einer gespeicherten Datei; wirft bei Path-Traversal. */
export function absoluteMediaPath(storageKey: string): string {
  if (path.isAbsolute(storageKey) || storageKey.includes("..")) {
    throw new Error("Invalid storage key");
  }

  const root = path.resolve(env.MEDIA_ROOT);
  const resolved = path.resolve(root, storageKey);
  const relative = path.relative(root, resolved);

  if (relative.startsWith("..") || path.isAbsolute(relative)) {
    throw new Error("Invalid storage path");
  }

  return resolved;
}
