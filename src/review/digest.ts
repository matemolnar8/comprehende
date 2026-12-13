import { addedSymbols, lineDelta } from "../schema/hunk-meta.ts";
import { formatStoredHunkRef } from "../schema/identity.ts";
import { isLockfilePath } from "../schema/lockfile.ts";
import type { DiffFile, FileStatus } from "../schema/types.ts";

export type DigestKind = "logic" | "test" | "docs" | "generated" | "rename" | "copy" | "move";

export type DiffBucketKind = "code" | "tests" | "docs" | "mechanical";

export type DiffBucketStat = {
  bucket: DiffBucketKind;
  files: number;
  added: number;
  removed: number;
};

const DIFF_BUCKET_ORDER: readonly DiffBucketKind[] = ["code", "tests", "docs", "mechanical"];

const DIFF_BUCKET_LABELS: Record<DiffBucketKind, string> = {
  code: "Code",
  tests: "Tests",
  docs: "Docs",
  mechanical: "Mechanical",
};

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

export type MovedPeer = {
  path: string;
  lines: number;
};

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

export type ChangeDigest = {
  files: DigestFile[];
  dirs: DigestDir[];
  totalHunks: number;
};

const MIN_DIR_RENAMES = 5;
const MIN_PARTIAL_MOVED_LINES = 10;
const MIN_PEER_LINES = 5;
const MAX_MOVED_PEERS = 2;

/** One line per file. No patch text, so this stays small on large diffs. */
export function buildDigest(files: readonly DiffFile[]): ChangeDigest {
  const renamedToPath = new Map<string, string>();
  for (const file of files) {
    if (file.oldPath !== undefined && file.relocation?.kind !== "copy") {
      renamedToPath.set(file.oldPath, file.path);
    }
  }
  const listed = files
    .filter((file) => !file.binary || file.image)
    .map((file) => ({ file, digest: digestFile(file, renamedToPath) }));
  markMirrors(listed);
  const digests = listed.map(({ digest }) => digest);
  markPairs(digests);
  markReplaces(digests);
  return {
    files: digests,
    dirs: mechanicalDirs(digests),
    totalHunks: digests.reduce((total, file) => total + file.hunks.length, 0),
  };
}

function digestFile(file: DiffFile, renamedToPath: ReadonlyMap<string, string>): DigestFile {
  const hunks: DigestHunk[] = file.hunks.map((hunk) => {
    const delta = lineDelta(hunk.lines);
    const addedLines = hunk.lines.filter((line) => line.kind === "add").map((line) => line.text);
    const content = hunk.lines.filter((line) => line.kind !== "ctx");
    return {
      ref: formatStoredHunkRef(
        hunk.oldStart === 0 && hunk.newStart === 0
          ? { path: file.path }
          : file.oldPath === undefined
            ? { path: file.path, oldStart: hunk.oldStart, newStart: hunk.newStart }
            : {
                path: file.path,
                oldPath: file.oldPath,
                oldStart: hunk.oldStart,
                newStart: hunk.newStart,
              },
      ),
      oldStart: hunk.oldStart,
      newStart: hunk.newStart,
      added: delta.added,
      removed: delta.removed,
      symbols: addedSymbols(addedLines),
      moved: content.length > 0 && content.every((line) => line.moved !== undefined),
    };
  });
  const added = hunks.reduce((total, hunk) => total + hunk.added, 0);
  const removed = hunks.reduce((total, hunk) => total + hunk.removed, 0);
  const digest: DigestFile = {
    path: file.path,
    status: file.status,
    kind: classifyKind(file, hunks, added, removed),
    added,
    removed,
    hunks,
  };
  if (file.oldPath !== undefined) {
    digest.oldPath = file.oldPath;
  }
  const { movedFrom, movedTo } = collectMovedPeers(file, renamedToPath);
  if (movedFrom !== undefined) {
    digest.movedFrom = movedFrom;
  }
  if (movedTo !== undefined) {
    digest.movedTo = movedTo;
  }
  return digest;
}

function collectMovedPeers(
  file: DiffFile,
  renamedToPath: ReadonlyMap<string, string>,
): {
  movedFrom: MovedPeer[] | undefined;
  movedTo: MovedPeer[] | undefined;
} {
  const from = new Map<string, number>();
  const to = new Map<string, number>();
  const oldSideSelf = file.oldPath ?? file.path;
  for (const hunk of file.hunks) {
    for (const line of hunk.lines) {
      if (line.moved === undefined) {
        continue;
      }
      const rawPeer = line.moved.path;
      if (line.kind === "add") {
        if (rawPeer === oldSideSelf) {
          continue;
        }
        const peer = renamedToPath.get(rawPeer) ?? rawPeer;
        from.set(peer, (from.get(peer) ?? 0) + 1);
      } else if (line.kind === "del") {
        if (rawPeer === file.path) {
          continue;
        }
        to.set(rawPeer, (to.get(rawPeer) ?? 0) + 1);
      }
    }
  }
  const sortPeers = (counts: Map<string, number>): MovedPeer[] | undefined => {
    if (counts.size === 0) {
      return undefined;
    }
    return [...counts.entries()]
      .map(([path, lines]) => ({ path, lines }))
      .sort((a, b) => b.lines - a.lines || (a.path < b.path ? -1 : a.path > b.path ? 1 : 0));
  };
  return { movedFrom: sortPeers(from), movedTo: sortPeers(to) };
}

function classifyKind(
  file: DiffFile,
  hunks: DigestHunk[],
  added: number,
  removed: number,
): DigestKind {
  // Check similarity too so hunkless (binary/image) relocations with edits are not treated as pure.
  const pureRelocation =
    added === 0 &&
    removed === 0 &&
    (file.relocation?.similarity === undefined || file.relocation.similarity === 100);
  if (pureRelocation) {
    if (file.relocation?.kind === "copy") {
      return "copy";
    }
    if (file.relocation?.kind === "rename" || file.status === "renamed") {
      return "rename";
    }
  }
  if (file.generated === true) {
    return "generated";
  }
  if (isTestPath(file.path)) {
    return "test";
  }
  if (isDocsPath(file.path)) {
    return "docs";
  }
  if (isGeneratedPath(file.path)) {
    return "generated";
  }
  if (hunks.length > 0 && hunks.every((hunk) => hunk.moved)) {
    return "move";
  }
  return "logic";
}

function isTestPath(path: string): boolean {
  if (/(^|\/)(__tests__|tests?)(\/|$)/.test(path)) {
    return true;
  }
  if (/\.(test|spec)\.[a-z]+$/i.test(path)) {
    return true;
  }
  const base = path.split("/").pop() ?? path;
  return /(^test_.*|.*_test\.[a-z]+$)/i.test(base);
}

function isDocsPath(path: string): boolean {
  return /\.(md|mdx|txt|rst)$/i.test(path);
}

function isGeneratedPath(path: string): boolean {
  return (
    /(^|\/)(dist|build|coverage)\//.test(path) ||
    /\.(min\.js|bundle\.js|snap)$/i.test(path) ||
    /(^|\/)(__snapshots__|snapshots?)\//.test(path) ||
    /\.gen\./.test(path)
  );
}

/** Same directory, same stem without the test affix. A prefix: the extension may differ. */
function pairTarget(path: string, kind: DigestKind): string | undefined {
  if (kind !== "test") {
    return undefined;
  }
  const slash = path.lastIndexOf("/");
  const dir = slash === -1 ? "" : path.slice(0, slash + 1);
  const base = slash === -1 ? path : path.slice(slash + 1);
  const stem = base
    .replace(/\.(test|spec)(\.[a-z]+)?$/i, "")
    .replace(/^test_(.+?)(?:\.[a-z]+)?$/i, "$1")
    .replace(/_test(\.[a-z]+)?$/i, "");
  if (stem === base || stem === "") {
    return undefined;
  }
  return `${dir}${stem}`;
}

/** Pair a test file only when a non-test code file with the same directory and stem is in the diff. */
function markPairs(digests: DigestFile[]): void {
  const nonTestStems = new Set<string>();
  for (const digest of digests) {
    if (digest.kind === "test" || digest.kind === "docs" || digest.kind === "generated") {
      continue;
    }
    for (const stem of fileStems(digest.path)) {
      nonTestStems.add(stem);
    }
  }
  for (const digest of digests) {
    const target = pairTarget(digest.path, digest.kind);
    if (target !== undefined && nonTestStems.has(target)) {
      digest.pairsWith = target;
    }
  }
}

function fileStems(path: string): string[] {
  const slash = path.lastIndexOf("/");
  const dir = slash === -1 ? "" : path.slice(0, slash + 1);
  const base = slash === -1 ? path : path.slice(slash + 1);
  const stems = [path];
  const dts = base.replace(/\.d\.[cm]?ts$/i, "");
  if (dts !== base && dts !== "") {
    stems.push(`${dir}${dts}`);
  }
  const dot = base.lastIndexOf(".");
  if (dot > 0) {
    stems.push(`${dir}${base.slice(0, dot)}`);
  }
  return stems;
}

/**
 * Files with identical added+removed line multisets are sync copies.
 * The first path wins; the rest point at it so the reader skips them.
 */
function markMirrors(listed: readonly { file: DiffFile; digest: DigestFile }[]): void {
  const byShape = new Map<string, { file: DiffFile; digest: DigestFile }[]>();
  for (const item of listed) {
    const { digest } = item;
    if (digest.kind === "move" || digest.added + digest.removed === 0) {
      continue;
    }
    const shape = `${digest.added}:${digest.removed}`;
    const bucket = byShape.get(shape);
    if (bucket === undefined) {
      byShape.set(shape, [item]);
    } else {
      bucket.push(item);
    }
  }
  for (const bucket of byShape.values()) {
    if (bucket.length < 2) {
      continue;
    }
    const byKey = new Map<string, DigestFile[]>();
    for (const { file, digest } of bucket) {
      const lines: string[] = [];
      for (const hunk of file.hunks) {
        for (const line of hunk.lines) {
          if (line.kind !== "ctx") {
            lines.push(`${line.kind}:${line.text}`);
          }
        }
      }
      if (lines.length === 0) {
        continue;
      }
      const key = lines.sort().join("\n");
      const cluster = byKey.get(key);
      if (cluster === undefined) {
        byKey.set(key, [digest]);
      } else {
        cluster.push(digest);
      }
    }
    for (const cluster of byKey.values()) {
      if (cluster.length < 2) {
        continue;
      }
      const first = cluster[0]?.path;
      if (first === undefined) {
        continue;
      }
      for (const digest of cluster.slice(1)) {
        digest.mirrorOf = first;
      }
    }
  }
}

/** One added and one deleted file with the same name, with no rename detected, pair up. */
function markReplaces(digests: DigestFile[]): void {
  const byName = new Map<string, { added: DigestFile[]; deleted: DigestFile[] }>();
  for (const digest of digests) {
    if (
      digest.oldPath !== undefined ||
      (digest.status !== "added" && digest.status !== "deleted")
    ) {
      continue;
    }
    const name = baseName(digest.path);
    const entry = byName.get(name) ?? { added: [], deleted: [] };
    entry[digest.status].push(digest);
    byName.set(name, entry);
  }
  for (const { added, deleted } of byName.values()) {
    const [fresh] = added;
    const [gone] = deleted;
    if (added.length === 1 && deleted.length === 1 && fresh !== undefined && gone !== undefined) {
      fresh.replaces = gone.path;
      gone.replacedBy = fresh.path;
    }
  }
}

function baseName(path: string): string {
  return path.split("/").at(-1) ?? path;
}

/** Kinds the draft puts in its `mechanical` group. */
function isMechanicalKind(kind: DigestKind): boolean {
  return kind === "rename" || kind === "copy" || kind === "move" || kind === "generated";
}

/** Mechanical files go to the draft `mechanical` group; a replaced file and its replacement do not. */
export function isMechanicalFile(
  file: Pick<DigestFile, "kind" | "replaces" | "replacedBy">,
): boolean {
  return (
    isMechanicalKind(file.kind) && file.replaces === undefined && file.replacedBy === undefined
  );
}

/** Collapse deterministic digest kinds into human-scannable buckets. */
export function fileBucket(
  file: Pick<DigestFile, "path" | "kind" | "replaces" | "replacedBy">,
): DiffBucketKind {
  if (isLockfilePath(file.path) || isMechanicalFile(file)) {
    return "mechanical";
  }
  if (file.kind === "test") {
    return "tests";
  }
  if (file.kind === "docs") {
    return "docs";
  }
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
    const entry = totals.get(bucket) ?? { bucket, files: 0, added: 0, removed: 0 };
    entry.files += 1;
    entry.added += file.added;
    entry.removed += file.removed;
    totals.set(bucket, entry);
  }
  const result: DiffBucketStat[] = [];
  for (const bucket of DIFF_BUCKET_ORDER) {
    const entry = totals.get(bucket);
    if (entry !== undefined && entry.files > 0) {
      result.push(entry);
    }
  }
  return result;
}

/** Compact single-line summary of non-empty buckets for digest output. */
export function formatBucketStats(buckets: readonly DiffBucketStat[]): string | undefined {
  if (buckets.length === 0) {
    return undefined;
  }
  return buckets
    .map((entry) => {
      const label = DIFF_BUCKET_LABELS[entry.bucket];
      if (entry.bucket === "mechanical" || (entry.added === 0 && entry.removed === 0)) {
        return `${label} ${entry.files} ${entry.files === 1 ? "file" : "files"}`;
      }
      return `${label} +${entry.added}/-${entry.removed}`;
    })
    .join(" · ");
}

function isPureRename(file: DigestFile): boolean {
  return file.kind === "rename";
}

/** Every directory above a path, `a/` then `a/b/`. The root is not one. */
function parentDirs(path: string): string[] {
  const parts = path.split("/").slice(0, -1);
  return parts.map((_, i) => `${parts.slice(0, i + 1).join("/")}/`);
}

function dirName(path: string): string {
  return path.slice(0, path.lastIndexOf("/") + 1);
}

/**
 * Shallowest directories whose changed files are all mechanical, at least half of them and at
 * least MIN_DIR_RENAMES pure renames, narrowed to the deepest directory with the same files.
 * Root-level files never collapse.
 */
function mechanicalDirs(files: DigestFile[]): DigestDir[] {
  const listed = files.filter(
    (file) =>
      !isLockfilePath(file.path) && file.replaces === undefined && file.replacedBy === undefined,
  );
  const total = new Map<string, number>();
  const mechanical = new Map<string, number>();
  const renames = new Map<string, number>();
  const bump = (counts: Map<string, number>, dir: string): void => {
    counts.set(dir, (counts.get(dir) ?? 0) + 1);
  };
  for (const file of listed) {
    for (const dir of parentDirs(file.path)) {
      bump(total, dir);
      if (isMechanicalFile(file) && file.mirrorOf === undefined) {
        bump(mechanical, dir);
      }
      if (isPureRename(file)) {
        bump(renames, dir);
      }
    }
  }
  const qualifies = (dir: string): boolean => {
    const count = total.get(dir) ?? 0;
    const pure = renames.get(dir) ?? 0;
    return mechanical.get(dir) === count && pure >= MIN_DIR_RENAMES && pure * 2 >= count;
  };
  const dirs: DigestDir[] = [];
  for (const top of total.keys()) {
    if (!qualifies(top) || parentDirs(top.slice(0, -1)).some(qualifies)) {
      continue;
    }
    const held = listed.filter((file) => file.path.startsWith(top));
    const dir =
      parentDirs(held[0]?.path ?? top)
        .filter((candidate) => held.every((file) => file.path.startsWith(candidate)))
        .at(-1) ?? top;
    const moves = new Set(
      held
        .filter(isPureRename)
        .map((file) =>
          file.oldPath !== undefined &&
          file.oldPath.split("/").at(-1) === file.path.split("/").at(-1)
            ? `${dirName(file.oldPath)}\0${dirName(file.path)}`
            : "",
        ),
    );
    const [move] = moves;
    const [from, to] =
      moves.size === 1 && move !== undefined && move !== "" ? move.split("\0") : [];
    const entry: DigestDir = { dir, renames: renames.get(top) ?? 0 };
    if (from !== undefined && to !== undefined) {
      entry.move = { from, to };
    }
    dirs.push(entry);
  }
  return dirs;
}

/** The collapsed directory whose ref covers `path`, if any. */
export function digestDirOf(digest: ChangeDigest, path: string): DigestDir | undefined {
  return digest.dirs.find((item) => path.startsWith(item.dir));
}

/** `preface` lines print right under the header. */
export function formatDigest(
  digest: ChangeDigest,
  range: string,
  preface: readonly string[] = [],
): string {
  const files = digest.files.length;
  const header = `# Digest ${range} — ${files} file${files === 1 ? "" : "s"}, ${digest.totalHunks} hunk${digest.totalHunks === 1 ? "" : "s"}`;
  const buckets = formatBucketStats(summarizeBuckets(digest.files));
  const lines = [header, ...preface, ...(buckets === undefined ? [] : [`buckets: ${buckets}`])];
  const printed = new Set<DigestDir>();
  for (const file of digest.files) {
    const dir = digestDirOf(digest, file.path);
    if (dir !== undefined && !printed.has(dir)) {
      printed.add(dir);
      lines.push(formatDir(dir));
    }
    if (dir === undefined || !isPureRename(file)) {
      lines.push(formatFile(file));
    }
  }
  return lines.join("\n");
}

function formatDir(dir: DigestDir): string {
  const bits = [`- ${dir.dir}`, `${dir.renames} files renamed +0/-0`, "rename"];
  if (dir.move !== undefined) {
    bits.push(`moved from ${dir.move.from} to ${dir.move.to}`);
  }
  return bits.join(" · ");
}

function formatFile(file: DigestFile): string {
  const bits = [`- ${file.path}`, `${file.status} +${file.added}/-${file.removed}`, file.kind];
  if (file.oldPath !== undefined) {
    bits.push(`was ${file.oldPath}`);
  }
  const pureMove = file.hunks.length > 0 && file.hunks.every((hunk) => hunk.moved);
  const movedFrom = formatMovedSide(file.movedFrom, file.added, "from", pureMove, file.replaces);
  if (movedFrom !== undefined) {
    bits.push(movedFrom);
  }
  const movedTo = formatMovedSide(file.movedTo, file.removed, "to", pureMove, file.replacedBy);
  if (movedTo !== undefined) {
    bits.push(movedTo);
  }
  if (file.hunks.length > 1) {
    bits.push(`hunks: ${file.hunks.map((hunk) => hunk.ref).join(" ")}`);
  }
  const symbols = [...new Set(file.hunks.flatMap((hunk) => hunk.symbols))];
  if (symbols.length > 0) {
    bits.push(`symbols: ${symbols.join(", ")}`);
  }
  if (file.pairsWith !== undefined) {
    bits.push(`pairs with ${file.pairsWith}.*`);
  }
  if (file.mirrorOf !== undefined) {
    bits.push(`same change as ${file.mirrorOf}`);
  }
  if (file.replaces !== undefined) {
    bits.push(`replaces ${file.replaces}, not a move`);
  }
  if (file.replacedBy !== undefined) {
    bits.push(`replaced by ${file.replacedBy}, not a move`);
  }
  return bits.join(" · ");
}

function formatMovedSide(
  peers: readonly MovedPeer[] | undefined,
  sideTotal: number,
  side: "from" | "to",
  pureMove: boolean,
  replacedPath: string | undefined,
): string | undefined {
  if (peers === undefined || peers.length === 0 || sideTotal === 0) {
    return undefined;
  }
  const filtered =
    replacedPath === undefined ? peers : peers.filter((peer) => peer.path !== replacedPath);
  if (filtered.length === 0) {
    return undefined;
  }
  const kept = pureMove ? filtered : filtered.filter((peer) => peer.lines >= MIN_PEER_LINES);
  const keptLines = kept.reduce((sum, peer) => sum + peer.lines, 0);
  if (kept.length === 0 || (!pureMove && keptLines < MIN_PARTIAL_MOVED_LINES)) {
    return undefined;
  }
  const shown = kept.slice(0, MAX_MOVED_PEERS).map((peer) => peer.path);
  const extra = kept.length - shown.length;
  const targets = extra > 0 ? `${shown.join(", ")} (+${extra} more)` : shown.join(", ");
  const verb = side === "from" ? "moved from" : "moved to";
  if (pureMove) {
    return `${verb} ${targets}`;
  }
  const unit = side === "from" ? "added lines" : "removed lines";
  return `${keptLines}/${sideTotal} ${unit} ${verb} ${targets}`;
}
