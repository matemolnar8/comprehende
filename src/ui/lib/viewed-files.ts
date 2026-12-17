import { useCallback, useEffect, useState } from "react";
import { readKey, writeKey } from "./storage.ts";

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

export const serializeViewed = (paths: Set<string>) => JSON.stringify([...paths].sort());

export function setPathsViewed(
  paths: Set<string>,
  targets: readonly string[],
  viewed: boolean,
): Set<string> {
  const next = new Set(paths);
  for (const path of targets) {
    if (viewed) next.add(path);
    else next.delete(path);
  }
  return next;
}

export const setPathViewed = (paths: Set<string>, path: string, viewed: boolean) =>
  setPathsViewed(paths, [path], viewed);

export function useViewedFiles(baseSha: string | undefined, headSha: string | undefined) {
  const key =
    baseSha !== undefined && headSha !== undefined ? viewedStorageKey(baseSha, headSha) : null;
  const read = (storageKey: string | null) =>
    storageKey === null ? new Set<string>() : parseViewed(readKey(sessionStorage, storageKey));
  const [viewedPaths, setPaths] = useState(() => read(key));
  useEffect(() => {
    setPaths(read(key));
  }, [key]);
  const setFilesViewed = useCallback(
    (targets: readonly string[], viewed: boolean) => {
      if (key === null || targets.length === 0) return;
      setPaths((current) => {
        const next = setPathsViewed(current, targets, viewed);
        writeKey(sessionStorage, key, serializeViewed(next));
        return next;
      });
    },
    [key],
  );
  const setFileViewed = useCallback(
    (path: string, viewed: boolean) => setFilesViewed([path], viewed),
    [setFilesViewed],
  );
  return { viewedPaths, setFileViewed, setFilesViewed };
}

export function readingCounts(
  paths: readonly string[],
  viewed: ReadonlySet<string>,
): ReadingCounts {
  const unique = new Set(paths);
  let viewedCount = 0;
  for (const path of unique) {
    if (viewed.has(path)) viewedCount += 1;
  }
  return { total: unique.size, viewed: viewedCount, left: unique.size - viewedCount };
}

/** Null when the list has no files. Progress is the reader's attention, not a verdict. */
export function readingStatus(
  paths: readonly string[],
  viewed: ReadonlySet<string>,
): ReadingStatus | null {
  const counts = readingCounts(paths, viewed);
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

export function reviewReadingPaths(review: {
  groups: readonly { files: readonly string[] }[];
  unassigned: { files: readonly string[] };
  lockfiles: { files: readonly string[] };
}): string[] {
  return [
    ...new Set([
      ...review.groups.flatMap((group) => group.files),
      ...review.unassigned.files,
      ...review.lockfiles.files,
    ]),
  ];
}

/** Binary paths git skipped. Null when nothing was skipped. */
export function skippedBinaryNote(
  skipped: readonly { path: string; reason: string }[],
): string | null {
  const paths = skipped.flatMap((file) => (file.reason === "binary" ? [file.path] : []));
  return paths.length === 0 ? null : paths.join(", ");
}
