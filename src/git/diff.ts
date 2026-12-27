import { isImagePath } from "../schema/image.ts";
import { isLockfilePath } from "../schema/lockfile.ts";
import type {
  DiffFile,
  FileStatus,
  HunkIndex,
  HunkRef,
  LiveHunk,
  Relocation,
  ReviewSource,
} from "../schema/types.ts";
import { generatedPaths } from "./blob.ts";
import { git } from "./exec.ts";
import { markMovedLines } from "./moved.ts";
import { assertSafePath, rangeLabel, resolveCommitPair } from "./repo.ts";

const HUNK_HEADER = /^@@ -(\d+)(?:,(\d+))? \+(\d+)(?:,(\d+))? @@/;
const FULL_SHA = /^(?:[0-9a-f]{40}|[0-9a-f]{64})$/;
const DIFF_ARGS = [
  "diff",
  "--find-renames",
  "--find-copies",
  "-U3",
  "--no-color",
  "--no-ext-diff",
  "--end-of-options",
];

const C_ESCAPES: Record<string, number> = {
  a: 7,
  b: 8,
  t: 9,
  n: 10,
  v: 11,
  f: 12,
  r: 13,
  '"': 34,
  "\\": 92,
};

const textEncoder = new TextEncoder();
const textDecoder = new TextDecoder();
const DIFF_CACHE_LIMIT = 4;
const diffCache = new Map<string, Promise<readonly DiffFile[]>>();

export type ReadDiffOptions = { moved?: boolean; generated?: boolean };

type NameStatusEntry = {
  status: FileStatus;
  path: string;
  oldPath?: string;
  /** Similarity index from `R075` / `C100`. */
  similarity?: number;
  /** True when the status letter is `C` (copy), not `R` (rename). */
  copy?: boolean;
};

type NumstatEntry = {
  path: string;
  oldPath?: string;
  added: number | null;
  removed: number | null;
};

/**
 * Reads the C-style quoted path that starts at `text[start]`, as git writes it for names with `"`,
 * a backslash, or control characters. Octal escapes are raw bytes, so `\303\251` is UTF-8 "é".
 */
function readQuotedGitPath(text: string, start = 0): { path: string; end: number } | undefined {
  if (text[start] !== '"') return undefined;
  const bytes: number[] = [];

  for (let i = start + 1; i < text.length;) {
    const char = String.fromCodePoint(text.codePointAt(i) ?? 0);
    if (char === '"') {
      return { path: textDecoder.decode(new Uint8Array(bytes)), end: i + 1 };
    }
    if (char !== "\\") {
      bytes.push(...textEncoder.encode(char));
      i += char.length;
      continue;
    }

    const octal = /^[0-3][0-7]{2}/.exec(text.slice(i + 1, i + 4));
    if (octal) {
      bytes.push(Number.parseInt(octal[0], 8));
      i += 4;
      continue;
    }

    const escaped = C_ESCAPES[text[i + 1] ?? ""];
    if (escaped === undefined) return undefined;
    bytes.push(escaped);
    i += 2;
  }

  return undefined;
}

/** A path from a git diff header line: quoted as a whole, or as is. */
export function unquoteGitPath(raw: string): string {
  const quoted = readQuotedGitPath(raw);
  return quoted && quoted.end === raw.length ? quoted.path : raw;
}

function statusFromCode(code: string): FileStatus {
  if (code.startsWith("A")) return "added";
  if (code.startsWith("D")) return "deleted";
  return "modified";
}

export function parseNameStatus(stdout: string): NameStatusEntry[] {
  const parts = stdout.split("\0").filter(Boolean);
  const entries: NameStatusEntry[] = [];

  for (let i = 0; i < parts.length;) {
    const code = parts[i++];
    if (!code) break;

    if (code.startsWith("R") || code.startsWith("C")) {
      const oldPath = parts[i++];
      const path = parts[i++];
      if (!oldPath || !path) break;
      const score = /^[RC](\d+)/.exec(code)?.[1];
      entries.push({
        status: "renamed",
        path,
        oldPath,
        ...(score ? { similarity: Number(score) } : {}),
        ...(code.startsWith("C") ? { copy: true } : {}),
      });
    } else {
      const path = parts[i++];
      if (!path) break;
      entries.push({ status: statusFromCode(code), path });
    }
  }

  return entries;
}

/** Git `--numstat -z`: `added\tdeleted\tpath\0`, or `added\tdeleted\t\0old\0new\0` for a rename. */
export function parseNumstat(stdout: string): Map<string, NumstatEntry> {
  const parts = stdout.split("\0");
  const stats = new Map<string, NumstatEntry>();

  for (let i = 0; i < parts.length;) {
    const field = parts[i++];
    if (!field) continue;

    const match = /^(-|\d+)\t(-|\d+)\t(.*)$/.exec(field);
    if (!match?.[1] || !match[2] || match[3] === undefined) break;

    const added = match[1] === "-" ? null : Number(match[1]);
    const removed = match[2] === "-" ? null : Number(match[2]);
    if (match[3]) {
      stats.set(match[3], { path: match[3], added, removed });
    } else {
      const oldPath = parts[i++];
      const path = parts[i++];
      if (!oldPath || !path) break;
      stats.set(path, { path, oldPath, added, removed });
    }
  }

  return stats;
}

export async function resolveSource(
  cwd: string,
  baseRef: string,
  headRef: string,
): Promise<{ source: ReviewSource; baseSha: string; headSha: string }> {
  const [baseSha, headSha] = await resolveCommitPair(cwd, baseRef, headRef);
  return {
    source: { baseRef, headRef, range: rangeLabel(baseRef, headRef), baseSha, headSha },
    baseSha,
    headSha,
  };
}

/**
 * A diff between two commit SHAs never changes, and `serve` asks for the same pinned pair on every
 * request. With hundreds of binaries, rename and copy detection costs about a second per call.
 * Callers share the result, so they must not change it.
 */
export function readDiff(
  cwd: string,
  baseRef: string,
  headRef: string,
  options?: ReadDiffOptions,
): Promise<readonly DiffFile[]> {
  const resolvedOptions: Required<ReadDiffOptions> = {
    moved: options?.moved ?? true,
    generated: options?.generated ?? true,
  };
  if (!FULL_SHA.test(baseRef) || !FULL_SHA.test(headRef)) {
    return resolveCommitPair(cwd, baseRef, headRef).then(([baseSha, headSha]) =>
      readDiffAt(cwd, baseSha, headSha, resolvedOptions),
    );
  }

  const key = `${cwd}\0${baseRef}\0${headRef}\0${resolvedOptions.moved ? 1 : 0}\0${resolvedOptions.generated ? 1 : 0}`;
  const cached = diffCache.get(key);
  if (cached) {
    diffCache.delete(key);
    diffCache.set(key, cached);
    return cached;
  }

  const read = readDiffAt(cwd, baseRef, headRef, resolvedOptions);
  diffCache.set(key, read);
  read.catch(() => {
    if (diffCache.get(key) === read) diffCache.delete(key);
  });
  if (diffCache.size > DIFF_CACHE_LIMIT) {
    const oldestKey = diffCache.keys().next().value;
    if (oldestKey !== undefined) diffCache.delete(oldestKey);
  }
  return read;
}

function buildLockfileStub(entry: NameStatusEntry, stat: NumstatEntry | undefined): DiffFile {
  const counts =
    stat !== undefined && stat.added !== null && stat.removed !== null
      ? { added: stat.added, removed: stat.removed }
      : undefined;
  return {
    path: entry.path,
    ...(entry.oldPath ? { oldPath: entry.oldPath } : {}),
    status: entry.status,
    binary: counts === undefined,
    image: false,
    headerPatch: "",
    patch: "",
    hunks: [],
    ...(entry.status === "renamed" && entry.oldPath
      ? {
          relocation: {
            kind: entry.copy ? ("copy" as const) : ("rename" as const),
            ...(entry.similarity !== undefined ? { similarity: entry.similarity } : {}),
          },
        }
      : {}),
    ...counts,
  };
}

function mergeLockfileStubs(
  entries: readonly NameStatusEntry[],
  lockEntries: readonly NameStatusEntry[],
  parsed: readonly DiffFile[],
  numstatOut: string,
): DiffFile[] {
  const stats = parseNumstat(numstatOut);
  const byPath = new Map(parsed.map((file) => [file.path, file]));
  const stubs = new Map(
    lockEntries.map((entry) => [entry.path, buildLockfileStub(entry, stats.get(entry.path))]),
  );

  const merged: DiffFile[] = [];
  const seen = new Set<string>();
  for (const entry of entries) {
    const file = stubs.get(entry.path) ?? byPath.get(entry.path);
    if (!file || seen.has(file.path)) continue;
    seen.add(file.path);
    merged.push(file);
  }
  for (const file of parsed) {
    if (!seen.has(file.path)) merged.push(file);
  }
  return merged;
}

/** Every path whose content differs across the range. A rename gives both paths. */
export async function readChangedPaths(cwd: string, range: string): Promise<string[]> {
  const output = await git(cwd, [
    "diff",
    "--no-renames",
    "--name-only",
    "-z",
    "--end-of-options",
    range,
  ]);
  return output.split("\0").filter(Boolean);
}

/** Every changed path of the range, with the old path of a rename or copy. No patch text. */
export async function readNameStatus(
  cwd: string,
  baseRef: string,
  headRef: string,
): Promise<NameStatusEntry[]> {
  const output = await git(cwd, [
    "diff",
    "--find-renames",
    "--find-copies",
    "--name-status",
    "-z",
    "--end-of-options",
    `${baseRef}...${headRef}`,
  ]);
  return parseNameStatus(output);
}

async function readDiffAt(
  cwd: string,
  baseRef: string,
  headRef: string,
  options: Required<ReadDiffOptions>,
): Promise<DiffFile[]> {
  const range = `${baseRef}...${headRef}`;
  const changed = await readChangedPaths(cwd, range);
  if (changed.length === 0) return [];

  const entries = changed.some(isLockfilePath) ? await readNameStatus(cwd, baseRef, headRef) : [];

  const lockEntries = entries.filter((entry) => isLockfilePath(entry.path));
  const excludes = [
    ...new Set(
      lockEntries.flatMap((entry) => [
        `:(exclude)${entry.path}`,
        ...(entry.oldPath ? [`:(exclude)${entry.oldPath}`] : []),
      ]),
    ),
  ];

  const diffArgs = [...DIFF_ARGS, range, ...(excludes.length > 0 ? ["--", ".", ...excludes] : [])];
  const numstatPromise =
    lockEntries.length > 0
      ? git(cwd, [
          "diff",
          "--find-renames",
          "--find-copies",
          "--numstat",
          "-z",
          "--end-of-options",
          range,
          "--",
          ...lockEntries.map((entry) => entry.path),
        ])
      : Promise.resolve("");

  const [diffOutput, numstatOutput] = await Promise.all([git(cwd, diffArgs), numstatPromise]);
  const parsed = classifyDiffFiles(parseUnifiedDiff(diffOutput)).filter(
    (file) => !isLockfilePath(file.path),
  );

  const files =
    lockEntries.length === 0
      ? parsed
      : mergeLockfileStubs(entries, lockEntries, parsed, numstatOutput);

  if (options.moved) markMovedLines(files);

  if (options.generated) {
    const candidates = files.filter(
      (file) => !file.binary && file.status !== "deleted" && !isLockfilePath(file.path),
    );
    const generated = await generatedPaths(
      cwd,
      headRef,
      candidates.map((file) => file.path),
    );
    for (const file of candidates) {
      if (generated.has(file.path)) file.generated = true;
    }
  }

  return files;
}

export async function readPathDiff(
  cwd: string,
  baseRef: string,
  headRef: string,
  path: string,
  oldPath?: string,
  options?: Pick<ReadDiffOptions, "moved">,
): Promise<DiffFile | undefined> {
  assertSafePath(path);
  if (oldPath !== undefined) assertSafePath(oldPath);

  const [baseSha, headSha] =
    FULL_SHA.test(baseRef) && FULL_SHA.test(headRef)
      ? [baseRef, headRef]
      : await resolveCommitPair(cwd, baseRef, headRef);

  const pathArgs = oldPath && oldPath !== path ? [oldPath, path] : [path];
  const diffOutput = await git(cwd, [...DIFF_ARGS, `${baseSha}...${headSha}`, "--", ...pathArgs]);
  const files = classifyDiffFiles(parseUnifiedDiff(diffOutput));

  if (options?.moved ?? true) markMovedLines(files);
  return findDiffFile(files, path);
}

/** Exact path wins. A copy's old path is the file it came from, which may still be in the diff. */
export const findDiffFile = <T extends { path: string; oldPath?: string }>(
  files: readonly T[],
  path: string,
) => files.find((file) => file.path === path) ?? files.find((file) => file.oldPath === path);

export function hunkIndexFromFiles(source: ReviewSource, files: readonly DiffFile[]): HunkIndex {
  const hunks: HunkRef[] = [];
  const skipped: HunkIndex["skipped"] = [];

  for (const file of files) {
    if (file.binary && !file.image) {
      skipped.push({ path: file.path, reason: "binary" });
    } else if (!file.image && isLockfilePath(file.path)) {
      skipped.push({ path: file.path, reason: "lockfile" });
    } else {
      hunks.push(...file.hunks.map(toHunkRef));
    }
  }

  return { source, hunks, skipped };
}

export async function readHunkIndex(
  cwd: string,
  baseRef: string,
  headRef: string,
): Promise<HunkIndex> {
  const { source, baseSha, headSha } = await resolveSource(cwd, baseRef, headRef);
  const files = await readDiffAt(cwd, baseSha, headSha, { moved: false, generated: false });
  return hunkIndexFromFiles(source, files);
}

export const toHunkRef = (hunk: HunkRef): HunkRef => ({
  path: hunk.path,
  ...(hunk.oldPath !== undefined ? { oldPath: hunk.oldPath } : {}),
  oldStart: hunk.oldStart,
  oldLines: hunk.oldLines,
  newStart: hunk.newStart,
  newLines: hunk.newLines,
});

export function filePatchFromGit(file: DiffFile, hunks: LiveHunk[]): string {
  if (hunks.length === 0) return "";
  const selected = new Set(hunks);
  const isWholeFile =
    file.hunks.length === selected.size && file.hunks.every((hunk) => selected.has(hunk));
  return isWholeFile
    ? file.patch
    : `${file.headerPatch}${hunks.map((hunk) => hunk.patch).join("")}`;
}

const stripPrefix = (name: string) =>
  name.startsWith("a/") || name.startsWith("b/") ? name.slice(2) : name;

/** A `---` or `+++` path: git appends a tab to unquoted names with spaces. */
function stripDiffPath(raw: string): string | undefined {
  const name = unquoteGitPath(raw.split("\t")[0] ?? raw);
  return name === "/dev/null" ? undefined : stripPrefix(name);
}

/** `"a/x" "b/y"`, `"a/x" b/y`, or `a/x "b/y"`. A name with no quotes has no `"` in it. */
function parseDiffGitLine(line: string): string {
  const rest = line.slice(11);
  const first = readQuotedGitPath(rest);
  if (first && rest[first.end] === " ") {
    return stripPrefix(unquoteGitPath(rest.slice(first.end + 1)));
  }

  const split = rest.indexOf(' "');
  const second = split === -1 ? undefined : readQuotedGitPath(rest, split + 1);
  if (second && second.end === rest.length) return stripPrefix(second.path);

  const match = /^a\/(.*) b\/\1$/.exec(rest) ?? /^a\/.* b\/(.*)$/.exec(rest);
  return match?.[1] ?? rest;
}

type DiffParserState = {
  path: string;
  status: FileStatus;
  binary: boolean;
  hunks: LiveHunk[];
  oldFile?: string;
  newFile?: string;
  renameFrom?: string;
  renameTo?: string;
  origin?: Relocation["kind"];
  similarity?: number;
  oldMode?: string;
  newMode?: string;
  active?: LiveHunk;
  hunkRaw: string;
  headerPatch: string;
  patch: string;
  oldLine: number;
  newLine: number;
};

function closeActiveHunk(state: DiffParserState): void {
  if (!state.active) return;
  state.active.patch = state.hunkRaw;
  state.hunks.push(state.active);
  state.active = undefined;
  state.hunkRaw = "";
}

/** What changed in a text file that git prints with no `@@` hunk. */
function hunklessChange(state: DiffParserState): string {
  if (state.origin) return "relocation";
  if (state.status === "added") return "Added empty file";
  if (state.status === "deleted") return "Deleted empty file";
  if (state.oldMode && state.newMode) return `Mode ${state.oldMode} → ${state.newMode}`;
  return "No changed lines"; // A textconv filter can hide every change.
}

function finalizeDiffFile(state: DiffParserState): DiffFile {
  closeActiveHunk(state);

  const path = state.renameTo ?? state.newFile ?? state.path;
  const oldCandidate = state.renameFrom ?? state.oldFile;
  const oldPath = oldCandidate && oldCandidate !== path ? oldCandidate : undefined;

  let status = state.status;
  if (status === "modified") {
    if (!state.oldFile && state.newFile) status = "added";
    else if (!state.newFile && state.oldFile) status = "deleted";
    else if (oldPath) status = "renamed";
  }

  let hunks = state.binary
    ? []
    : state.hunks.map((hunk) => ({ ...hunk, path, ...(oldPath ? { oldPath } : {}) }));
  if (!state.binary && hunks.length === 0) {
    hunks = [markerHunk(path, oldPath, hunklessChange(state))];
  }

  return {
    path,
    ...(oldPath ? { oldPath } : {}),
    status,
    binary: state.binary,
    image: false,
    headerPatch: state.headerPatch,
    patch: state.patch,
    hunks,
    ...(state.origin && oldPath
      ? {
          relocation: {
            kind: state.origin,
            ...(state.similarity !== undefined ? { similarity: state.similarity } : {}),
          },
        }
      : {}),
  };
}

function appendHunkLine(state: DiffParserState, line: string): void {
  if (!state.active || line.startsWith("\\")) return;

  const marker = line[0];
  const body = marker === "+" || marker === "-" || marker === " " ? line.slice(1) : line;
  if (marker === "+") {
    state.active.lines.push({
      kind: "add",
      oldNumber: null,
      newNumber: state.newLine++,
      text: body,
    });
  } else if (marker === "-") {
    state.active.lines.push({
      kind: "del",
      oldNumber: state.oldLine++,
      newNumber: null,
      text: body,
    });
  } else {
    state.active.lines.push({
      kind: "ctx",
      oldNumber: state.oldLine++,
      newNumber: state.newLine++,
      text: body,
    });
  }
}

function applyHeaderLine(state: DiffParserState, line: string): void {
  if (line.startsWith("similarity index ")) {
    const similarityMatch = /^similarity index (\d+)%$/.exec(line);
    if (similarityMatch?.[1] !== undefined) state.similarity = Number(similarityMatch[1]);
  } else if (line.startsWith("rename from ") || line.startsWith("copy from ")) {
    state.origin = line.startsWith("copy") ? "copy" : "rename";
    state.renameFrom = unquoteGitPath(line.slice(line.indexOf("from ") + 5));
  } else if (line.startsWith("rename to ") || line.startsWith("copy to ")) {
    state.origin = line.startsWith("copy") ? "copy" : "rename";
    state.renameTo = unquoteGitPath(line.slice(line.indexOf("to ") + 3));
    state.status = "renamed";
  } else if (line.startsWith("old mode ")) {
    state.oldMode = line.slice(9);
  } else if (line.startsWith("new mode ")) {
    state.newMode = line.slice(9);
  } else if (line.startsWith("new file mode ")) {
    state.status = "added";
    state.newMode = line.slice(14);
  } else if (line.startsWith("deleted file mode ")) {
    state.status = "deleted";
    state.oldMode = line.slice(18);
  } else if (line.startsWith("Binary files ") || line.startsWith("GIT binary patch")) {
    state.binary = true;
  } else if (line.startsWith("--- ")) {
    state.oldFile = stripDiffPath(line.slice(4));
  } else if (line.startsWith("+++ ")) {
    state.newFile = stripDiffPath(line.slice(4));
  }
}

const headerLine = (file: DiffFile, start: string): string | undefined =>
  file.headerPatch
    .split("\n")
    .find((line) => line.startsWith(start))
    ?.slice(start.length);

/**
 * Git prints a file that turned into a symlink or a submodule (or back) as a deleted section and an
 * added section with one path. Joins them, so one path is always one file.
 */
function joinTypeChange(deleted: DiffFile, added: DiffFile): DiffFile {
  const [removal] = deleted.hunks;
  const [addition] = added.hunks;
  if (deleted.binary || added.binary || !removal || !addition) {
    return {
      ...added,
      status: "modified",
      binary: true,
      headerPatch: deleted.headerPatch + added.headerPatch,
      patch: deleted.patch + added.patch,
      hunks: [],
    };
  }

  const oldName = headerLine(deleted, "--- ") ?? headerLine(added, "+++ ");
  const newName = headerLine(added, "+++ ") ?? headerLine(deleted, "--- ");
  const headerPatch = [
    deleted.headerPatch.split("\n", 1)[0],
    `old mode ${headerLine(deleted, "deleted file mode ")}`,
    `new mode ${headerLine(added, "new file mode ")}`,
    `--- ${oldName}`,
    `+++ ${newName}`,
    "",
  ].join("\n");
  const header = `@@ -${removal.oldStart},${removal.oldLines} +${addition.newStart},${addition.newLines} @@`;
  const body = [removal, addition].map((hunk) => hunk.patch.slice(hunk.patch.indexOf("\n") + 1));
  const patch = `${header}\n${body.join("")}`;
  return {
    ...added,
    status: "modified",
    headerPatch,
    patch: headerPatch + patch,
    hunks: [
      {
        ...addition,
        oldStart: removal.oldStart,
        oldLines: removal.oldLines,
        header,
        lines: [...removal.lines, ...addition.lines],
        patch,
      },
    ],
  };
}

export function parseUnifiedDiff(text: string): DiffFile[] {
  const files: DiffFile[] = [];
  const closeFile = (closing: DiffParserState) => {
    const file = finalizeDiffFile(closing);
    const previous = files.at(-1);
    if (previous?.path === file.path && previous.status === "deleted" && file.status === "added") {
      files[files.length - 1] = joinTypeChange(previous, file);
    } else {
      files.push(file);
    }
  };
  let state: DiffParserState | undefined;

  for (let offset = 0; offset < text.length;) {
    const newlineIndex = text.indexOf("\n", offset);
    const lineEnd = newlineIndex === -1 ? text.length : newlineIndex;
    const rawEnd = newlineIndex === -1 ? text.length : newlineIndex + 1;
    const line = text.slice(offset, lineEnd);
    const raw = text.slice(offset, rawEnd);
    offset = rawEnd;

    if (line.startsWith("diff --git ")) {
      if (state) closeFile(state);
      state = {
        path: parseDiffGitLine(line),
        status: "modified",
        binary: false,
        hunks: [],
        hunkRaw: "",
        headerPatch: raw,
        patch: raw,
        oldLine: 0,
        newLine: 0,
      };
      continue;
    }

    if (!state) continue;
    state.patch += raw;

    const headerMatch = HUNK_HEADER.exec(line);
    if (headerMatch) {
      closeActiveHunk(state);
      const oldStart = Number(headerMatch[1]);
      const oldLines = headerMatch[2] ? Number(headerMatch[2]) : 1;
      const newStart = Number(headerMatch[3]);
      const newLines = headerMatch[4] ? Number(headerMatch[4]) : 1;

      state.oldLine = oldStart;
      state.newLine = newStart;
      state.hunkRaw = raw;
      state.active = {
        path: state.path,
        oldStart,
        oldLines,
        newStart,
        newLines,
        header: line,
        lines: [],
        patch: "",
      };
      continue;
    }

    if (state.active) {
      state.hunkRaw += raw;
      appendHunkLine(state, line);
      continue;
    }

    state.headerPatch += raw;
    applyHeaderLine(state, line);
  }

  if (state) closeFile(state);
  return files;
}

const markerHunk = (path: string, oldPath: string | undefined, header: string): LiveHunk => ({
  path,
  ...(oldPath ? { oldPath } : {}),
  oldStart: 0,
  oldLines: 0,
  newStart: 0,
  newLines: 0,
  header,
  lines: [],
  patch: "",
});

export const flattenHunks = (files: readonly DiffFile[]) =>
  files.flatMap((file) =>
    (file.binary && !file.image) || isLockfilePath(file.path) ? [] : file.hunks,
  );

export const classifyDiffFiles = (files: DiffFile[]) =>
  files.map((file) =>
    isImagePath(file.path) || (file.oldPath !== undefined && isImagePath(file.oldPath))
      ? { ...file, image: true, hunks: [markerHunk(file.path, file.oldPath, "image")] }
      : file,
  );
