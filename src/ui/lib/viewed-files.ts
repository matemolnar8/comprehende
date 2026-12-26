import { useCallback, useEffect, useState } from "react";
import { hunkKey, type HunkRef } from "../../schema/identity.ts";
import { readKey, writeKey } from "./storage.ts";

export type ReadingFile = {
  path: string;
  /** Canonical hunk keys (`hunkKey`) for this file in a scope, or `[path]` when it has no hunks. */
  keys: readonly string[];
};

export type ReadingGroup = {
  files: readonly string[];
  fileHunks?: Readonly<Record<string, readonly string[]>>;
};

export type ReadingCounts = { total: number; viewed: number; left: number };
export type ReadingStatus = ReadingCounts & {
  /** Short mark for a row: "1/3" or "Viewed". */
  label: string;
  /** Standalone mark: "1 of 3 files viewed", "0 of 1 file viewed", or "All files viewed". */
  filesLabel: string;
};

export const viewedStorageKey = (baseSha: string, headSha: string) =>
  `comprehende.viewed.${baseSha}.${headSha}`;

export function parseViewed(raw: string | null): Set<string> {
  if (!raw) return new Set();
  try {
    const parsed: unknown = JSON.parse(raw);
    return Array.isArray(parsed) && parsed.every((item): item is string => typeof item === "string")
      ? new Set(parsed)
      : new Set();
  } catch {
    return new Set();
  }
}

export const serializeViewed = (keys: Set<string>) => JSON.stringify([...keys].sort());

export function setKeysViewed(
  keys: Set<string>,
  targets: readonly string[],
  viewed: boolean,
): Set<string> {
  const next = new Set(keys);
  for (const key of targets) {
    if (viewed) next.add(key);
    else next.delete(key);
  }
  return next;
}

type HunkBearingFile = {
  path: string;
  hunks: readonly Pick<HunkRef, "path" | "oldPath" | "oldStart" | "newStart">[];
};

export function fileViewedKeys(file: HunkBearingFile): string[] {
  return file.hunks.length > 0 ? file.hunks.map(hunkKey) : [file.path];
}

export function readingFileOf(file: HunkBearingFile): ReadingFile {
  return { path: file.path, keys: fileViewedKeys(file) };
}

export function groupReadingFiles(group: ReadingGroup): ReadingFile[] {
  const uniquePaths = [...new Set(group.files)];
  return uniquePaths.map((path) => {
    const keys =
      group.fileHunks !== undefined && Object.hasOwn(group.fileHunks, path)
        ? group.fileHunks[path]
        : undefined;
    return { path, keys: keys !== undefined && keys.length > 0 ? keys : [path] };
  });
}

export function areKeysViewed(keys: readonly string[], viewed: ReadonlySet<string>): boolean {
  return keys.length > 0 && keys.every((key) => viewed.has(key));
}

function mergeReadingFiles(files: readonly ReadingFile[]): Map<string, Set<string>> {
  const byPath = new Map<string, Set<string>>();
  for (const file of files) {
    const keys = byPath.get(file.path) ?? new Set<string>();
    for (const key of file.keys) keys.add(key);
    byPath.set(file.path, keys);
  }
  return byPath;
}

export function useViewedHunks(baseSha: string | undefined, headSha: string | undefined) {
  const key =
    baseSha !== undefined && headSha !== undefined ? viewedStorageKey(baseSha, headSha) : null;
  const read = (storageKey: string | null) =>
    storageKey === null ? new Set<string>() : parseViewed(readKey(sessionStorage, storageKey));
  const [viewedKeys, setKeys] = useState(() => read(key));
  useEffect(() => {
    setKeys(read(key));
  }, [key]);
  const updateKeysViewed = useCallback(
    (targets: readonly string[], viewed: boolean) => {
      if (key === null || targets.length === 0) return;
      setKeys((current) => {
        const next = setKeysViewed(current, targets, viewed);
        writeKey(sessionStorage, key, serializeViewed(next));
        return next;
      });
    },
    [key],
  );
  return { viewedKeys, setKeysViewed: updateKeysViewed };
}

export function readingCounts(
  files: readonly ReadingFile[],
  viewed: ReadonlySet<string>,
): ReadingCounts {
  const byPath = mergeReadingFiles(files);
  let viewedCount = 0;
  for (const keys of byPath.values()) {
    if (areKeysViewed([...keys], viewed)) viewedCount += 1;
  }
  return { total: byPath.size, viewed: viewedCount, left: byPath.size - viewedCount };
}

/** Null when the list has no files. Progress is the reader's attention, not a verdict. */
export function readingStatus(
  files: readonly ReadingFile[],
  viewed: ReadonlySet<string>,
): ReadingStatus | null {
  const counts = readingCounts(files, viewed);
  if (counts.total === 0) return null;
  const done = counts.left === 0;
  return {
    ...counts,
    label: done ? "Viewed" : `${counts.viewed}/${counts.total}`,
    filesLabel: done
      ? "All files viewed"
      : `${counts.viewed} of ${counts.total} ${counts.total === 1 ? "file" : "files"} viewed`,
  };
}

export function reviewReadingFiles(review: {
  groups: readonly ReadingGroup[];
  unassigned: ReadingGroup;
  lockfiles: ReadingGroup;
}): ReadingFile[] {
  const merged = mergeReadingFiles(
    [...review.groups, review.unassigned, review.lockfiles].flatMap(groupReadingFiles),
  );
  return [...merged.entries()].map(([path, keys]) => ({ path, keys: [...keys] }));
}

/** Binary paths git skipped. Null when nothing was skipped. */
export function skippedBinaryNote(
  skipped: readonly { path: string; reason: string }[],
): string | null {
  const paths = skipped.flatMap((file) => (file.reason === "binary" ? [file.path] : []));
  return paths.length === 0 ? null : paths.join(", ");
}
