import {
  addedSymbols,
  bucketShowsFileCount,
  DIFF_BUCKET_LABELS,
  DIFF_BUCKET_ORDER,
  lineDelta,
  type DiffBucketKind,
  type DiffBucketStat,
} from "../schema/hunk-meta.ts";
import { formatStoredHunkRef } from "../schema/identity.ts";
import { isLockfilePath } from "../schema/lockfile.ts";
import type { DiffFile, FileStatus } from "../schema/types.ts";

export { bucketShowsFileCount, DIFF_BUCKET_LABELS, type DiffBucketKind, type DiffBucketStat };

export type DigestKind = "logic" | "test" | "docs" | "generated" | "rename" | "copy" | "move";

export type DigestHunk = {
  /** Same syntax as hunkRefs: a path, or path@oldStart+newStart. */
  ref: string;
  oldStart: number;
  newStart: number;
  added: number;
  removed: number;
  symbols: string[];
  /** Every added and removed line is a moved block (see markMovedLines). */
  moved: boolean;
};

export type MovedPeer = { path: string; lines: number };

export type DigestFile = {
  path: string;
  oldPath?: string;
  status: FileStatus;
  kind: DigestKind;
  added: number;
  removed: number;
  hunks: DigestHunk[];
  /** Cross-file sources of moved added lines, largest first. */
  movedFrom?: MovedPeer[];
  /** Cross-file destinations of moved removed lines, largest first. */
  movedTo?: MovedPeer[];
  /** Test file whose source candidate lives next to it. Verify with show. */
  pairsWith?: string;
  /** First path of a cluster of files that received the same change. Trust it; read one. */
  mirrorOf?: string;
  /** Deleted file with the same name that git did not pair as a rename: a new version, not a move. */
  replaces?: string;
  /** The added file that replaces this deleted one. */
  replacedBy?: string;
};

/**
 * A directory whose changed files are all mechanical, at least half of them pure renames.
 * One digest line and one directory ref stand for the renames; other files keep their lines.
 */
export type DigestDir = {
  /** Ends in `/`, the same syntax as a directory hunk ref. */
  dir: string;
  renames: number;
  /** Shared move of every rename, when each kept its file name. */
  move?: { from: string; to: string };
};
export type ChangeDigest = { files: DigestFile[]; dirs: DigestDir[]; totalHunks: number };

const TEST_PATH_RE = /(^|\/)(__tests__|tests?)(\/|$)|\.(test|spec)\.[a-z]+$/i;
const TEST_BASENAME_RE = /(^test_.*|.*_test\.[a-z]+$)/i;
const DOCS_PATH_RE = /\.(md|mdx|txt|rst)$/i;
const GENERATED_PATH_RE =
  /(^|\/)(dist|build|coverage|__snapshots__|snapshots?)\/|\.(min\.js|bundle\.js|snap)$|\.gen\./i;

function appendToMap<K, V>(map: Map<K, V[]>, key: K, value: V): void {
  const list = map.get(key);
  if (list) list.push(value);
  else map.set(key, [value]);
}

/** Every directory above a path, `a/` then `a/b/`. The root is not one. */
function parentDirs(path: string): string[] {
  return path
    .split("/")
    .slice(0, -1)
    .map((_, index, segments) => `${segments.slice(0, index + 1).join("/")}/`);
}

function dirName(path: string): string {
  return path.slice(0, path.lastIndexOf("/") + 1);
}

/**
 * Files with identical added+removed line multisets are sync copies.
 * The first path wins; the rest point at it so the reader skips them.
 */
function markMirrorFiles(listed: readonly { file: DiffFile; digest: DigestFile }[]): void {
  const byShape = new Map<string, { file: DiffFile; digest: DigestFile }[]>();
  for (const entry of listed) {
    if (entry.digest.kind !== "move" && entry.digest.added + entry.digest.removed > 0) {
      appendToMap(byShape, `${entry.digest.added}:${entry.digest.removed}`, entry);
    }
  }

  for (const bucket of byShape.values()) {
    if (bucket.length < 2) continue;
    const byContent = new Map<string, DigestFile[]>();
    for (const { file, digest } of bucket) {
      const changedLines = file.hunks.flatMap((hunk) =>
        hunk.lines.filter((line) => line.kind !== "ctx").map((line) => `${line.kind}:${line.text}`),
      );
      if (changedLines.length > 0) {
        appendToMap(byContent, changedLines.sort().join("\n"), digest);
      }
    }

    for (const cluster of byContent.values()) {
      const [leader, ...mirrors] = cluster;
      if (!leader || mirrors.length === 0) continue;
      for (const mirror of mirrors) {
        mirror.mirrorOf = leader.path;
      }
    }
  }
}

/** Pair a test file only when a non-test code file with the same directory and stem is in the diff. */
function markTestPairs(digests: readonly DigestFile[]): void {
  const sourceStems = new Set<string>();
  for (const digest of digests) {
    if (digest.kind === "test" || digest.kind === "docs" || digest.kind === "generated") continue;
    const dir = dirName(digest.path);
    const base = digest.path.slice(digest.path.lastIndexOf("/") + 1);
    sourceStems.add(digest.path);

    const withoutDts = base.replace(/\.d\.[cm]?ts$/i, "");
    if (withoutDts !== base && withoutDts) sourceStems.add(`${dir}${withoutDts}`);

    const dotIndex = base.lastIndexOf(".");
    if (dotIndex > 0) sourceStems.add(`${dir}${base.slice(0, dotIndex)}`);
  }

  for (const digest of digests) {
    if (digest.kind !== "test") continue;
    const dir = dirName(digest.path);
    const base = digest.path.slice(digest.path.lastIndexOf("/") + 1);
    const stem = base
      .replace(/\.(test|spec)(\.[a-z]+)?$/i, "")
      .replace(/^test_(.+?)(?:\.[a-z]+)?$/i, "$1")
      .replace(/_test(\.[a-z]+)?$/i, "");
    if (stem !== base && stem && sourceStems.has(`${dir}${stem}`)) {
      digest.pairsWith = `${dir}${stem}`;
    }
  }
}

/** One added and one deleted file with the same name, with no rename detected, pair up. */
function markReplacedFiles(digests: readonly DigestFile[]): void {
  const byName = new Map<string, { added: DigestFile[]; deleted: DigestFile[] }>();
  for (const digest of digests) {
    if (digest.oldPath || (digest.status !== "added" && digest.status !== "deleted")) continue;
    const name = digest.path.split("/").at(-1) ?? digest.path;
    const bucket = byName.get(name) ?? { added: [], deleted: [] };
    bucket[digest.status].push(digest);
    byName.set(name, bucket);
  }

  for (const { added, deleted } of byName.values()) {
    const [addedFile] = added;
    const [deletedFile] = deleted;
    if (added.length === 1 && deleted.length === 1 && addedFile && deletedFile) {
      addedFile.replaces = deletedFile.path;
      deletedFile.replacedBy = addedFile.path;
    }
  }
}

/** One line per file. No patch text, so this stays small on large diffs. */
export function buildDigest(files: readonly DiffFile[]): ChangeDigest {
  const renamedTo = new Map(
    files.flatMap((file) =>
      file.oldPath && file.relocation?.kind !== "copy" ? [[file.oldPath, file.path] as const] : [],
    ),
  );
  const listed = files
    .filter((file) => !file.binary || file.image)
    .map((file) => ({ file, digest: digestFile(file, renamedTo) }));

  markMirrorFiles(listed);

  const digests = listed.map((entry) => entry.digest);
  markTestPairs(digests);
  markReplacedFiles(digests);

  return {
    files: digests,
    dirs: mechanicalDirs(digests),
    totalHunks: digests.reduce((sum, file) => sum + file.hunks.length, 0),
  };
}

function classifyDigestKind(
  file: DiffFile,
  hunks: readonly DigestHunk[],
  added: number,
  removed: number,
): DigestKind {
  // Check similarity too so hunkless (binary/image) relocations with edits are not treated as pure.
  const isPureRelocation =
    added === 0 &&
    removed === 0 &&
    (file.relocation?.similarity ?? 100) === 100 &&
    (file.relocation !== undefined || file.status === "renamed");
  if (isPureRelocation) {
    return file.relocation?.kind === "copy" ? "copy" : "rename";
  }

  if (file.generated) return "generated";

  const base = file.path.split("/").pop() ?? file.path;
  if (TEST_PATH_RE.test(file.path) || TEST_BASENAME_RE.test(base)) return "test";
  if (DOCS_PATH_RE.test(file.path)) return "docs";
  if (GENERATED_PATH_RE.test(file.path)) return "generated";
  if (hunks.length > 0 && hunks.every((hunk) => hunk.moved)) return "move";
  return "logic";
}

function sortMovedPeers(counts: ReadonlyMap<string, number>): MovedPeer[] | undefined {
  if (counts.size === 0) return undefined;
  return [...counts]
    .map(([path, lines]) => ({ path, lines }))
    .sort((a, b) => b.lines - a.lines || (a.path < b.path ? -1 : a.path > b.path ? 1 : 0));
}

function digestFile(file: DiffFile, renamedTo: ReadonlyMap<string, string>): DigestFile {
  const hunks: DigestHunk[] = file.hunks.map((hunk) => {
    const delta = lineDelta(hunk.lines);
    const contentLines = hunk.lines.filter((line) => line.kind !== "ctx");
    const refTarget =
      hunk.oldStart === 0 && hunk.newStart === 0
        ? { path: file.path }
        : {
            path: file.path,
            ...(file.oldPath ? { oldPath: file.oldPath } : {}),
            oldStart: hunk.oldStart,
            newStart: hunk.newStart,
          };

    return {
      ref: formatStoredHunkRef(refTarget),
      oldStart: hunk.oldStart,
      newStart: hunk.newStart,
      added: delta.added,
      removed: delta.removed,
      symbols: addedSymbols(
        hunk.lines.filter((line) => line.kind === "add").map((line) => line.text),
      ),
      moved: contentLines.length > 0 && contentLines.every((line) => line.moved !== undefined),
    };
  });

  const added = hunks.reduce((sum, hunk) => sum + hunk.added, 0);
  const removed = hunks.reduce((sum, hunk) => sum + hunk.removed, 0);

  const fromCounts = new Map<string, number>();
  const toCounts = new Map<string, number>();
  const oldSelf = file.oldPath ?? file.path;

  for (const hunk of file.hunks) {
    for (const line of hunk.lines) {
      if (!line.moved) continue;
      if (line.kind === "add" && line.moved.path !== oldSelf) {
        const peer = renamedTo.get(line.moved.path) ?? line.moved.path;
        fromCounts.set(peer, (fromCounts.get(peer) ?? 0) + 1);
      } else if (line.kind === "del" && line.moved.path !== file.path) {
        toCounts.set(line.moved.path, (toCounts.get(line.moved.path) ?? 0) + 1);
      }
    }
  }

  const movedFrom = sortMovedPeers(fromCounts);
  const movedTo = sortMovedPeers(toCounts);
  const kind = classifyDigestKind(file, hunks, added, removed);

  return {
    path: file.path,
    ...(file.oldPath ? { oldPath: file.oldPath } : {}),
    status: file.status,
    kind,
    added,
    removed,
    hunks,
    ...(movedFrom ? { movedFrom } : {}),
    ...(movedTo ? { movedTo } : {}),
  };
}

/** Mechanical files go to the draft `mechanical` group; a replaced file and its replacement do not. */
export const isMechanicalFile = (file: Pick<DigestFile, "kind" | "replaces" | "replacedBy">) =>
  (file.kind === "rename" ||
    file.kind === "copy" ||
    file.kind === "move" ||
    file.kind === "generated") &&
  !file.replaces &&
  !file.replacedBy;

/** Collapse deterministic digest kinds into human-scannable buckets. */
export function fileBucket(
  file: Pick<DigestFile, "path" | "kind" | "replaces" | "replacedBy">,
): DiffBucketKind {
  if (isLockfilePath(file.path) || isMechanicalFile(file)) return "mechanical";
  if (file.kind === "test") return "tests";
  if (file.kind === "docs") return "docs";
  return "code";
}

/** Bucket totals in fixed display order, omitting empty buckets. */
export function summarizeBuckets(
  files: readonly Pick<
    DigestFile,
    "path" | "kind" | "added" | "removed" | "replaces" | "replacedBy"
  >[],
): DiffBucketStat[] {
  const totals = new Map<DiffBucketKind, DiffBucketStat>();
  for (const file of files) {
    const bucket = fileBucket(file);
    const stat = totals.get(bucket) ?? { bucket, files: 0, added: 0, removed: 0 };
    stat.files++;
    stat.added += file.added;
    stat.removed += file.removed;
    totals.set(bucket, stat);
  }

  const ordered: DiffBucketStat[] = [];
  for (const bucket of DIFF_BUCKET_ORDER) {
    const stat = totals.get(bucket);
    if (stat && stat.files > 0) ordered.push(stat);
  }
  return ordered;
}

/** Compact single-line summary of non-empty buckets for digest output. */
export function formatBucketStats(buckets: readonly DiffBucketStat[]): string | undefined {
  if (buckets.length === 0) return undefined;
  return buckets
    .map((stat) =>
      bucketShowsFileCount(stat)
        ? `${DIFF_BUCKET_LABELS[stat.bucket]} ${stat.files} ${stat.files === 1 ? "file" : "files"}`
        : `${DIFF_BUCKET_LABELS[stat.bucket]} +${stat.added}/-${stat.removed}`,
    )
    .join(" · ");
}

const MIN_DIR_RENAMES = 5;

/**
 * Shallowest directories whose changed files are all mechanical, at least half of them and at
 * least MIN_DIR_RENAMES pure renames, narrowed to the deepest directory with the same files.
 * Root-level files never collapse.
 */
function mechanicalDirs(files: DigestFile[]): DigestDir[] {
  const listed = files.filter(
    (file) => !isLockfilePath(file.path) && !file.replaces && !file.replacedBy,
  );
  const totalByDir = new Map<string, number>();
  const mechanicalByDir = new Map<string, number>();
  const renamesByDir = new Map<string, number>();

  const bump = (counts: Map<string, number>, dir: string) => {
    counts.set(dir, (counts.get(dir) ?? 0) + 1);
  };

  for (const file of listed) {
    for (const dir of parentDirs(file.path)) {
      bump(totalByDir, dir);
      if (isMechanicalFile(file) && !file.mirrorOf) bump(mechanicalByDir, dir);
      if (file.kind === "rename") bump(renamesByDir, dir);
    }
  }

  const isMechanicalDir = (dir: string): boolean => {
    const totalCount = totalByDir.get(dir) ?? 0;
    const renameCount = renamesByDir.get(dir) ?? 0;
    return (
      mechanicalByDir.get(dir) === totalCount &&
      renameCount >= MIN_DIR_RENAMES &&
      renameCount * 2 >= totalCount
    );
  };

  const dirs: DigestDir[] = [];
  for (const top of totalByDir.keys()) {
    if (!isMechanicalDir(top) || parentDirs(top.slice(0, -1)).some(isMechanicalDir)) continue;

    const held = listed.filter((file) => file.path.startsWith(top));
    const dir =
      parentDirs(held[0]?.path ?? top)
        .filter((candidate) => held.every((file) => file.path.startsWith(candidate)))
        .at(-1) ?? top;

    const moves = new Set(
      held
        .filter((file) => file.kind === "rename")
        .map((file) =>
          file.oldPath && file.oldPath.split("/").at(-1) === file.path.split("/").at(-1)
            ? `${dirName(file.oldPath)}\0${dirName(file.path)}`
            : "",
        ),
    );

    const onlyMove = moves.size === 1 ? [...moves][0] : undefined;
    const [from, to] = onlyMove ? onlyMove.split("\0") : [];
    dirs.push({
      dir,
      renames: renamesByDir.get(top) ?? 0,
      ...(from && to ? { move: { from, to } } : {}),
    });
  }

  return dirs;
}

/** The collapsed directory whose ref covers `path`, if any. */
export const digestDirOf = (digest: ChangeDigest, path: string) =>
  digest.dirs.find((entry) => path.startsWith(entry.dir));

function formatMovedNote(
  peers: readonly MovedPeer[] | undefined,
  sideTotal: number,
  side: "from" | "to",
  isPureMove: boolean,
  replaced?: string,
): string | undefined {
  if (!peers?.length || !sideTotal) return undefined;

  const filtered = replaced ? peers.filter((peer) => peer.path !== replaced) : peers;
  const kept = isPureMove ? filtered : filtered.filter((peer) => peer.lines >= 5);
  const keptLines = kept.reduce((sum, peer) => sum + peer.lines, 0);
  if (kept.length === 0 || (!isPureMove && keptLines < 10)) return undefined;

  const shown = kept.slice(0, 2).map((peer) => peer.path);
  const targets =
    kept.length > 2 ? `${shown.join(", ")} (+${kept.length - 2} more)` : shown.join(", ");
  if (isPureMove) return `moved ${side} ${targets}`;
  const verb = side === "from" ? "added" : "removed";
  return `${keptLines}/${sideTotal} ${verb} lines moved ${side} ${targets}`;
}

/** `preface` lines print right under the header. */
export function formatDigest(
  digest: ChangeDigest,
  range: string,
  preface: readonly string[] = [],
): string {
  const fileCount = digest.files.length;
  const buckets = formatBucketStats(summarizeBuckets(digest.files));
  const lines = [
    `# Digest ${range} — ${fileCount} file${fileCount === 1 ? "" : "s"}, ${digest.totalHunks} hunk${digest.totalHunks === 1 ? "" : "s"}`,
    ...preface,
    ...(buckets ? [`buckets: ${buckets}`] : []),
  ];

  const printedDirs = new Set<DigestDir>();
  for (const file of digest.files) {
    const dir = digestDirOf(digest, file.path);
    if (dir && !printedDirs.has(dir)) {
      printedDirs.add(dir);
      lines.push(
        [
          `- ${dir.dir}`,
          `${dir.renames} files renamed +0/-0`,
          "rename",
          ...(dir.move ? [`moved from ${dir.move.from} to ${dir.move.to}`] : []),
        ].join(" · "),
      );
    }

    if (dir && file.kind === "rename") continue;

    const isPureMove = file.hunks.length > 0 && file.hunks.every((hunk) => hunk.moved);
    const symbols = [...new Set(file.hunks.flatMap((hunk) => hunk.symbols))];
    const parts = [
      `- ${file.path}`,
      `${file.status} +${file.added}/-${file.removed}`,
      file.kind,
      file.oldPath ? `was ${file.oldPath}` : undefined,
      formatMovedNote(file.movedFrom, file.added, "from", isPureMove, file.replaces),
      formatMovedNote(file.movedTo, file.removed, "to", isPureMove, file.replacedBy),
      file.hunks.length > 1 ? `hunks: ${file.hunks.map((hunk) => hunk.ref).join(" ")}` : undefined,
      symbols.length > 0 ? `symbols: ${symbols.join(", ")}` : undefined,
      file.pairsWith ? `pairs with ${file.pairsWith}.*` : undefined,
      file.mirrorOf ? `same change as ${file.mirrorOf}` : undefined,
      file.replaces ? `replaces ${file.replaces}, not a move` : undefined,
      file.replacedBy ? `replaced by ${file.replacedBy}, not a move` : undefined,
    ];
    lines.push(parts.filter(Boolean).join(" · "));
  }

  return lines.join("\n");
}
