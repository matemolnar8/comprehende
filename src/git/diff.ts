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
import { git } from "./exec.ts";
import { generatedPaths } from "./generated.ts";
import { markMovedLines } from "./moved.ts";
import {
  parseNameStatus,
  parseNumstat,
  type NameStatusEntry,
  type NumstatEntry,
} from "./name-status.ts";
import { readQuotedGitPath, unquoteGitPath } from "./quote.ts";
import { assertSafePath, assertSafeRef, rangeLabel, resolveCommit } from "./repo.ts";

const HUNK_HEADER = /^@@ -(\d+)(?:,(\d+))? \+(\d+)(?:,(\d+))? @@/;

export type ReadDiffOptions = {
  moved?: boolean;
  generated?: boolean;
};

export async function resolveSource(
  cwd: string,
  baseRef: string,
  headRef: string,
): Promise<{ source: ReviewSource; baseSha: string; headSha: string }> {
  assertSafeRef(baseRef);
  assertSafeRef(headRef);
  const [baseSha, headSha] = await Promise.all([
    resolveCommit(cwd, baseRef),
    resolveCommit(cwd, headRef),
  ]);
  return {
    source: { baseRef, headRef, range: rangeLabel(baseRef, headRef), baseSha, headSha },
    baseSha,
    headSha,
  };
}

const FULL_SHA = /^(?:[0-9a-f]{40}|[0-9a-f]{64})$/;
const DIFF_CACHE_LIMIT = 4;
const diffCache = new Map<string, Promise<readonly DiffFile[]>>();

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
  const moved = options?.moved ?? true;
  const generated = options?.generated ?? true;
  const resolvedOptions = { moved, generated };
  if (!FULL_SHA.test(baseRef) || !FULL_SHA.test(headRef)) {
    return readDiffUncached(cwd, baseRef, headRef, resolvedOptions);
  }
  const key = `${cwd}\0${baseRef}\0${headRef}\0${moved ? 1 : 0}\0${generated ? 1 : 0}`;
  const cached = diffCache.get(key);
  if (cached !== undefined) {
    diffCache.delete(key);
    diffCache.set(key, cached);
    return cached;
  }
  const read = readDiffAt(cwd, baseRef, headRef, resolvedOptions);
  diffCache.set(key, read);
  read.catch(() => {
    if (diffCache.get(key) === read) {
      diffCache.delete(key);
    }
  });
  if (diffCache.size > DIFF_CACHE_LIMIT) {
    const leastRecent = diffCache.keys().next().value;
    if (leastRecent !== undefined) {
      diffCache.delete(leastRecent);
    }
  }
  return read;
}

async function readDiffUncached(
  cwd: string,
  baseRef: string,
  headRef: string,
  options: Required<ReadDiffOptions>,
): Promise<DiffFile[]> {
  assertSafeRef(baseRef);
  assertSafeRef(headRef);
  const [baseSha, headSha] = await Promise.all([
    resolveCommit(cwd, baseRef),
    resolveCommit(cwd, headRef),
  ]);
  return readDiffAt(cwd, baseSha, headSha, options);
}

/** Diff endpoints the caller already resolved. */
async function readDiffAt(
  cwd: string,
  baseRef: string,
  headRef: string,
  options: Required<ReadDiffOptions> = { moved: true, generated: true },
): Promise<DiffFile[]> {
  const range = `${baseRef}...${headRef}`;
  const changedPaths = (
    await git(cwd, ["diff", "--no-renames", "--name-only", "-z", "--end-of-options", range])
  )
    .split("\0")
    .filter((path) => path !== "");
  if (changedPaths.length === 0) {
    return [];
  }

  const diffArgs = [
    "diff",
    "--find-renames",
    "--find-copies",
    "-U3",
    "--no-color",
    "--no-ext-diff",
    "--end-of-options",
    range,
  ];
  const hasLockfile = changedPaths.some((path) => isLockfilePath(path));
  let entries: NameStatusEntry[] = [];
  let lockEntries: NameStatusEntry[] = [];
  if (hasLockfile) {
    entries = parseNameStatus(
      await git(cwd, [
        "diff",
        "--find-renames",
        "--find-copies",
        "--name-status",
        "-z",
        "--end-of-options",
        range,
      ]),
    );
    lockEntries = entries.filter((entry) => isLockfilePath(entry.path));
  }

  if (lockEntries.length === 0) {
    const files = classifyDiffFiles(parseUnifiedDiff(await git(cwd, diffArgs))).filter(
      (file) => !isLockfilePath(file.path),
    );
    if (options.moved) {
      markMovedLines(files);
    }
    if (options.generated) {
      await markGenerated(cwd, headRef, files);
    }
    return files;
  }

  const excludes = [
    ...new Set(
      lockEntries.flatMap((entry) => {
        const paths = [`:(exclude)${entry.path}`];
        if (entry.oldPath !== undefined) {
          paths.push(`:(exclude)${entry.oldPath}`);
        }
        return paths;
      }),
    ),
  ];
  diffArgs.push("--", ".", ...excludes);

  const [diffStdout, numstatStdout] = await Promise.all([
    git(cwd, diffArgs),
    git(cwd, [
      "diff",
      "--find-renames",
      "--find-copies",
      "--numstat",
      "-z",
      "--end-of-options",
      range,
      "--",
      ...lockEntries.map((entry) => entry.path),
    ]),
  ]);
  const files = classifyDiffFiles(parseUnifiedDiff(diffStdout)).filter(
    (file) => !isLockfilePath(file.path),
  );
  const stats = parseNumstat(numstatStdout);
  const stubs = lockEntries.map((entry) => lockfileDiffFile(entry, stats.get(entry.path)));
  const merged = mergeDiffFiles(entries, files, stubs);
  if (options.moved) {
    markMovedLines(merged);
  }
  if (options.generated) {
    await markGenerated(cwd, headRef, merged);
  }
  return merged;
}

async function markGenerated(cwd: string, headRef: string, files: DiffFile[]): Promise<void> {
  const candidates = files.filter(
    (file) => !file.binary && file.status !== "deleted" && !isLockfilePath(file.path),
  );
  const generated = await generatedPaths(
    cwd,
    headRef,
    candidates.map((file) => file.path),
  );
  for (const file of candidates) {
    if (generated.has(file.path)) {
      file.generated = true;
    }
  }
}

export async function readPathsDiff(
  cwd: string,
  baseRef: string,
  headRef: string,
  paths: readonly string[],
): Promise<DiffFile[]> {
  const uniquePaths = [...new Set(paths)];
  for (const path of uniquePaths) {
    assertSafePath(path);
  }
  assertSafeRef(baseRef);
  assertSafeRef(headRef);
  if (uniquePaths.length === 0) {
    return [];
  }
  const [baseSha, headSha] =
    FULL_SHA.test(baseRef) && FULL_SHA.test(headRef)
      ? [baseRef, headRef]
      : await Promise.all([resolveCommit(cwd, baseRef), resolveCommit(cwd, headRef)]);
  const stdout = await git(cwd, [
    "diff",
    "--find-renames",
    "--find-copies",
    "-U3",
    "--no-color",
    "--no-ext-diff",
    "--end-of-options",
    `${baseSha}...${headSha}`,
    "--",
    ...uniquePaths,
  ]);
  return classifyDiffFiles(parseUnifiedDiff(stdout));
}

export async function readPathDiff(
  cwd: string,
  baseRef: string,
  headRef: string,
  path: string,
  oldPath?: string,
): Promise<DiffFile | undefined> {
  const paths = oldPath !== undefined && oldPath !== path ? [oldPath, path] : [path];
  const files = await readPathsDiff(cwd, baseRef, headRef, paths);
  return findDiffFile(files, path);
}

/** Exact path wins. A copy's old path is the file it came from, which may still be in the diff. */
export function findDiffFile<T extends { path: string; oldPath?: string }>(
  files: readonly T[],
  path: string,
): T | undefined {
  return files.find((file) => file.path === path) ?? files.find((file) => file.oldPath === path);
}

export function hunkIndexFromFiles(source: ReviewSource, files: readonly DiffFile[]): HunkIndex {
  const hunks: HunkRef[] = [];
  const skipped: HunkIndex["skipped"] = [];
  for (const file of files) {
    if (file.image) {
      for (const hunk of file.hunks) {
        hunks.push(toHunkRef(hunk));
      }
      continue;
    }
    if (file.binary) {
      skipped.push({ path: file.path, reason: "binary" });
      continue;
    }
    if (isLockfilePath(file.path)) {
      skipped.push({ path: file.path, reason: "lockfile" });
      continue;
    }
    for (const hunk of file.hunks) {
      hunks.push(toHunkRef(hunk));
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

export function toHunkRef(hunk: HunkRef): HunkRef {
  const ref: HunkRef = {
    path: hunk.path,
    oldStart: hunk.oldStart,
    oldLines: hunk.oldLines,
    newStart: hunk.newStart,
    newLines: hunk.newLines,
  };
  if (hunk.oldPath !== undefined) {
    ref.oldPath = hunk.oldPath;
  }
  return ref;
}

export function parseUnifiedDiff(text: string): DiffFile[] {
  const files: DiffFile[] = [];
  let current: FileBuilder | undefined;
  let offset = 0;
  while (offset < text.length) {
    const newline = text.indexOf("\n", offset);
    const lineEnd = newline === -1 ? text.length : newline;
    const line = text.slice(offset, lineEnd);
    const rawLine = text.slice(offset, newline === -1 ? text.length : newline + 1);
    if (line.startsWith("diff --git ")) {
      if (current !== undefined) {
        files.push(current.finish());
      }
      current = new FileBuilder(line, rawLine);
    } else if (current !== undefined) {
      current.consume(line, rawLine);
    }
    offset = newline === -1 ? text.length : newline + 1;
  }
  if (current !== undefined) {
    files.push(current.finish());
  }
  return files;
}

export function filePatchFromGit(file: DiffFile, hunks: LiveHunk[]): string {
  if (hunks.length === 0) {
    return "";
  }
  const selected = new Set(hunks);
  if (file.hunks.length === selected.size && file.hunks.every((hunk) => selected.has(hunk))) {
    return file.patch;
  }
  return `${file.headerPatch}${hunks.map((hunk) => hunk.patch).join("")}`;
}

class FileBuilder {
  path = "";
  oldPath: string | undefined;
  status: FileStatus = "modified";
  binary = false;
  hunks: LiveHunk[] = [];
  private oldFile: string | undefined;
  private newFile: string | undefined;
  private renameFrom: string | undefined;
  private renameTo: string | undefined;
  private origin: Relocation["kind"] | undefined;
  private similarity: number | undefined;
  private activeHunk: LiveHunk | undefined;
  private hunkRaw = "";
  private headerPatch: string;
  private patch: string;
  private oldCursor = 0;
  private newCursor = 0;

  constructor(diffGitLine: string, rawLine: string) {
    const parsed = parseDiffGitLine(diffGitLine);
    this.oldPath = parsed.oldPath;
    this.path = parsed.newPath;
    this.headerPatch = rawLine;
    this.patch = rawLine;
  }

  consume(line: string, rawLine: string): void {
    this.patch += rawLine;
    const hunkMatch = HUNK_HEADER.exec(line);
    if (hunkMatch) {
      this.closeHunk();
      this.startHunk(line, hunkMatch, rawLine);
      return;
    }
    if (this.activeHunk !== undefined) {
      this.hunkRaw += rawLine;
      if (!line.startsWith("\\")) {
        this.pushHunkLine(line);
      }
      return;
    }
    this.headerPatch += rawLine;
    if (line.startsWith("similarity index ")) {
      const score = /^similarity index (\d+)%$/.exec(line);
      if (score?.[1] !== undefined) {
        this.similarity = Number(score[1]);
      }
      return;
    }
    if (line.startsWith("rename from ")) {
      this.renameFrom = unquoteGitPath(line.slice("rename from ".length));
      this.origin = "rename";
      return;
    }
    if (line.startsWith("copy from ")) {
      this.renameFrom = unquoteGitPath(line.slice("copy from ".length));
      this.origin = "copy";
      return;
    }
    if (line.startsWith("rename to ")) {
      this.renameTo = unquoteGitPath(line.slice("rename to ".length));
      this.origin = "rename";
      this.status = "renamed";
      return;
    }
    if (line.startsWith("copy to ")) {
      this.renameTo = unquoteGitPath(line.slice("copy to ".length));
      this.origin = "copy";
      this.status = "renamed";
      return;
    }
    if (line.startsWith("new file mode")) {
      this.status = "added";
      return;
    }
    if (line.startsWith("deleted file mode")) {
      this.status = "deleted";
      return;
    }
    if (line.startsWith("Binary files ") || line.startsWith("GIT binary patch")) {
      this.binary = true;
      return;
    }
    if (line.startsWith("--- ")) {
      this.oldFile = stripDiffPath(line.slice(4));
      return;
    }
    if (line.startsWith("+++ ")) {
      this.newFile = stripDiffPath(line.slice(4));
    }
  }

  finish(): DiffFile {
    this.closeHunk();
    const path = this.renameTo ?? this.newFile ?? this.path;
    const oldCandidate = this.renameFrom ?? this.oldFile;
    const oldPath = oldCandidate !== undefined && oldCandidate !== path ? oldCandidate : undefined;
    let status = this.status;
    if (status === "modified") {
      if (this.oldFile === undefined && this.newFile !== undefined) {
        status = "added";
      } else if (this.newFile === undefined && this.oldFile !== undefined) {
        status = "deleted";
      } else if (oldPath !== undefined) {
        status = "renamed";
      }
    }
    let hunks = this.binary
      ? []
      : this.hunks.map((hunk) => {
          const next: LiveHunk = { ...hunk, path };
          if (oldPath !== undefined) {
            next.oldPath = oldPath;
          }
          return next;
        });
    if (!this.binary && hunks.length === 0 && oldPath !== undefined && this.origin !== undefined) {
      const marker: LiveHunk = {
        path,
        oldPath,
        oldStart: 0,
        oldLines: 0,
        newStart: 0,
        newLines: 0,
        header: "relocation",
        lines: [],
        patch: "",
      };
      hunks = [marker];
    }
    const file: DiffFile = {
      path,
      status,
      binary: this.binary,
      image: false,
      headerPatch: this.headerPatch,
      patch: this.patch,
      hunks,
    };
    if (oldPath !== undefined) {
      file.oldPath = oldPath;
    }
    if (this.origin !== undefined && oldPath !== undefined) {
      const relocation: Relocation = { kind: this.origin };
      if (this.similarity !== undefined) {
        relocation.similarity = this.similarity;
      }
      file.relocation = relocation;
    }
    return file;
  }

  private startHunk(header: string, match: RegExpExecArray, rawLine: string): void {
    const oldStart = Number(match[1]);
    const oldLines = match[2] === undefined ? 1 : Number(match[2]);
    const newStart = Number(match[3]);
    const newLines = match[4] === undefined ? 1 : Number(match[4]);
    this.oldCursor = oldStart;
    this.newCursor = newStart;
    this.hunkRaw = rawLine;
    this.activeHunk = {
      path: this.path,
      oldStart,
      oldLines,
      newStart,
      newLines,
      header,
      lines: [],
      patch: "",
    };
  }

  private pushHunkLine(line: string): void {
    const hunk = this.activeHunk;
    if (hunk === undefined) {
      return;
    }
    const prefix = line[0];
    const text = prefix === "+" || prefix === "-" || prefix === " " ? line.slice(1) : line;
    if (prefix === "+") {
      hunk.lines.push({ kind: "add", oldNumber: null, newNumber: this.newCursor, text });
      this.newCursor += 1;
      return;
    }
    if (prefix === "-") {
      hunk.lines.push({ kind: "del", oldNumber: this.oldCursor, newNumber: null, text });
      this.oldCursor += 1;
      return;
    }
    hunk.lines.push({ kind: "ctx", oldNumber: this.oldCursor, newNumber: this.newCursor, text });
    this.oldCursor += 1;
    this.newCursor += 1;
  }

  private closeHunk(): void {
    if (this.activeHunk !== undefined) {
      this.activeHunk.patch = this.hunkRaw;
      this.hunks.push(this.activeHunk);
      this.activeHunk = undefined;
      this.hunkRaw = "";
    }
  }
}

function parseDiffGitLine(line: string): { oldPath: string; newPath: string } {
  const rest = line.slice("diff --git ".length);
  const quoted = splitQuotedPair(rest);
  if (quoted !== undefined) {
    return { oldPath: stripPrefix(quoted.oldName), newPath: stripPrefix(quoted.newName) };
  }
  const match = /^a\/(.*) b\/(.*)$/.exec(rest);
  if (!match || match[1] === undefined || match[2] === undefined) {
    return { oldPath: rest, newPath: rest };
  }
  if (match[1] === match[2]) {
    return { oldPath: match[1], newPath: match[2] };
  }
  const equal = /^a\/(.*) b\/\1$/.exec(rest);
  if (equal && equal[1] !== undefined) {
    return { oldPath: equal[1], newPath: equal[1] };
  }
  return { oldPath: match[1], newPath: match[2] };
}

/** `"a/x" "b/y"`, `"a/x" b/y`, or `a/x "b/y"`. A name with no quotes has no `"` in it. */
function splitQuotedPair(rest: string): { oldName: string; newName: string } | undefined {
  const first = readQuotedGitPath(rest);
  if (first !== undefined) {
    return rest[first.end] === " "
      ? { oldName: first.path, newName: unquoteGitPath(rest.slice(first.end + 1)) }
      : undefined;
  }
  const split = rest.indexOf(' "');
  const second = split === -1 ? undefined : readQuotedGitPath(rest, split + 1);
  return second !== undefined && second.end === rest.length
    ? { oldName: rest.slice(0, split), newName: second.path }
    : undefined;
}

/** A `---` or `+++` path: git appends a tab to unquoted names with spaces. */
function stripDiffPath(raw: string): string | undefined {
  const name = unquoteGitPath(raw.split("\t")[0] ?? raw);
  return name === "/dev/null" ? undefined : stripPrefix(name);
}

function stripPrefix(name: string): string {
  return name.startsWith("a/") || name.startsWith("b/") ? name.slice(2) : name;
}

export function flattenHunks(files: readonly DiffFile[]): LiveHunk[] {
  const hunks: LiveHunk[] = [];
  for (const file of files) {
    if (file.binary && !file.image) {
      continue;
    }
    if (isLockfilePath(file.path)) {
      continue;
    }
    hunks.push(...file.hunks);
  }
  return hunks;
}

export function classifyDiffFiles(files: DiffFile[]): DiffFile[] {
  return files.map(classifyDiffFile);
}

function classifyDiffFile(file: DiffFile): DiffFile {
  if (!isImagePath(file.path) && (file.oldPath === undefined || !isImagePath(file.oldPath))) {
    return file;
  }
  return asImageFile(file);
}

function asImageFile(file: DiffFile): DiffFile {
  return { ...file, image: true, hunks: [imageLiveHunk(file.path, file.oldPath)] };
}

export function imageLiveHunk(path: string, oldPath?: string): LiveHunk {
  const hunk: LiveHunk = {
    path,
    oldStart: 0,
    oldLines: 0,
    newStart: 0,
    newLines: 0,
    header: "image",
    lines: [],
    patch: "",
  };
  if (oldPath !== undefined) {
    hunk.oldPath = oldPath;
  }
  return hunk;
}

function lockfileDiffFile(entry: NameStatusEntry, stat: NumstatEntry | undefined): DiffFile {
  const binary = stat === undefined || stat.added === null || stat.removed === null;
  const file: DiffFile = {
    path: entry.path,
    status: entry.status,
    binary,
    image: false,
    headerPatch: "",
    patch: "",
    hunks: [],
  };
  if (entry.oldPath !== undefined) {
    file.oldPath = entry.oldPath;
  }
  if (entry.status === "renamed" && entry.oldPath !== undefined) {
    const relocation: Relocation = { kind: entry.copy === true ? "copy" : "rename" };
    if (entry.similarity !== undefined) {
      relocation.similarity = entry.similarity;
    }
    file.relocation = relocation;
  }
  if (!binary && stat !== undefined && stat.added !== null && stat.removed !== null) {
    file.added = stat.added;
    file.removed = stat.removed;
  }
  return file;
}

function mergeDiffFiles(
  entries: NameStatusEntry[],
  files: DiffFile[],
  stubs: DiffFile[],
): DiffFile[] {
  const filesByPath = new Map(files.map((file) => [file.path, file]));
  const stubsByPath = new Map(stubs.map((file) => [file.path, file]));
  const out: DiffFile[] = [];
  const seen = new Set<string>();
  for (const entry of entries) {
    const file = stubsByPath.get(entry.path) ?? filesByPath.get(entry.path);
    if (file === undefined || seen.has(file.path)) {
      continue;
    }
    seen.add(file.path);
    out.push(file);
  }
  for (const file of files) {
    if (!seen.has(file.path)) {
      out.push(file);
    }
  }
  return out;
}

export function fileLanguage(path: string): string {
  if (isImagePath(path)) {
    return "image";
  }
  const ext = path.split(".").pop()?.toLowerCase();
  switch (ext) {
    case "ts":
    case "mts":
    case "cts":
      return "typescript";
    case "tsx":
      return "tsx";
    case "js":
    case "mjs":
    case "cjs":
      return "javascript";
    case "jsx":
      return "jsx";
    case "json":
      return "json";
    case "css":
      return "css";
    case "html":
    case "htm":
      return "html";
    case "md":
    case "mdx":
      return "markdown";
    case "yml":
    case "yaml":
      return "yaml";
    case "py":
      return "python";
    case "go":
      return "go";
    case "rs":
      return "rust";
    case "sh":
    case "bash":
      return "bash";
    default:
      return "plaintext";
  }
}
