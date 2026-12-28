import { dirname, join } from "node:path";
import { blobCacheKey, readBlob, resolveImageBlob, type BlobSpec } from "../git/blob.ts";
import { filePatchFromGit, flattenHunks, readDiff, readPathDiff, toHunkRef } from "../git/diff.ts";
import { GitError } from "../git/exec.ts";
import { blameFile, listCommits } from "../git/log.ts";
import { gitCommonDir, pinRange, readRepoIdentity, type PinnedRange } from "../git/repo.ts";
import {
  commentPinErrors,
  coverReview,
  coverageErrors,
  joinCoverage,
  staleCommentPins,
  type GroupCoverage,
  type ReviewCoverage,
  type StaleCommentPin,
} from "../review/coverage.ts";
import {
  buildDigest,
  isMechanicalFile,
  summarizeBuckets,
  type DigestFile,
} from "../review/digest.ts";
import { loadDocument, storedDocument } from "../review/load.ts";
import { matchHunks, type HunkDelta } from "../review/refresh.ts";
import { groupBlameRuns, lineDelta } from "../schema/hunk-meta.ts";
import { groupsHoldingPath, hunkKey, isDirHunkRef } from "../schema/identity.ts";
import { isImagePath } from "../schema/image.ts";
import { isLockfilePath } from "../schema/lockfile.ts";
import { legacyLookForErrors } from "../schema/review.ts";
import { groupSourceIds, sourceCitationErrors } from "../schema/source.ts";
import type {
  Attention,
  DiffFile,
  LiveHunk,
  ReviewDocument,
  ReviewGroup,
  Source,
} from "../schema/types.ts";
import { AGENT_MD_MEDIA_TYPE, agentMd } from "./agent-md.ts";
import { fenceInfos, imageTargets, isMarkdownPath, repositoryPath } from "./markdown.ts";
import { isSafePath, type ApiResource } from "./paths.ts";
import { loadThemes, type LoadedTheme } from "./theme.ts";
import {
  ApiError,
  REVIEW_BUCKETS,
  type ApiAttentionChange,
  type ApiBlame,
  type ApiChanges,
  type ApiFile,
  type ApiGroupChange,
  type ApiGroupFile,
  type ApiHunk,
  type ApiHunks,
  type ApiListChange,
  type ApiReview,
  type ApiTextChanges,
  type FileSide,
} from "./types.ts";

type JsonSnapshot = { encoding: "json"; body: unknown };
type BytesSnapshot = { encoding: "bytes"; mediaType: string; body: Uint8Array };
export type Snapshot = JsonSnapshot | BytesSnapshot;

/** Optional per-export cache of pre-loaded blobs and shared derived values. */
export type RenderCache = {
  blobs?: Map<string, Buffer | undefined>;
  review?: ApiReview;
  commonDir?: Promise<string>;
};

type CodeChanges = {
  delta: HunkDelta;
  /** Live hunks of each current group. */
  groups: ReadonlyMap<string, readonly LiveHunk[]>;
  /** The hunks each previous group had in the previous commits. */
  previousGroups: ReadonlyMap<string, readonly LiveHunk[]>;
};

/** The document joined with the live diff: all that a request for hunks or for one file needs. */
export type ReviewContext = {
  cwd: string;
  document: ReviewDocument;
  resolved: ApiReview["resolved"];
  files: readonly DiffFile[];
  coverage: ReviewCoverage;
  mergeBaseSha: string;
};

/** Adds what only the review itself shows. Each of these costs git spawns or file reads. */
export type FullReviewContext = ReviewContext & {
  /** The review this one was refreshed from, when its file is still there. */
  previous?: ReviewDocument;
  repo: ApiReview["repo"];
  staleCommentPins: StaleCommentPin[];
  commits: ApiReview["commits"];
  themes: LoadedTheme[];
};

type FileIndex = {
  byPath: Map<string, DiffFile>;
  byOld: Map<string, DiffFile>;
};

const diffIndexes = new WeakMap<readonly DiffFile[], FileIndex>();

function indexFiles(files: readonly DiffFile[]): FileIndex {
  const cached = diffIndexes.get(files);
  if (cached) return cached;

  const byPath = new Map<string, DiffFile>();
  const byOld = new Map<string, DiffFile>();

  for (const file of files) {
    if (!byPath.has(file.path)) byPath.set(file.path, file);
    if (file.oldPath && !byOld.has(file.oldPath)) byOld.set(file.oldPath, file);
  }

  const index = { byPath, byOld };
  diffIndexes.set(files, index);
  return index;
}

function lookupFile(files: readonly DiffFile[], path: string): DiffFile | undefined {
  const index = indexFiles(files);
  return index.byPath.get(path) ?? index.byOld.get(path);
}

function sidesFor(file: DiffFile): FileSide[] {
  if (file.status === "added") return ["new"];
  if (file.status === "deleted") return ["old"];
  return ["old", "new"];
}

function lockfileFiles(files: readonly DiffFile[]): DiffFile[] {
  return files.filter((file) => isLockfilePath(file.path) && !file.binary && !file.image);
}

function serializeHunk(hunk: LiveHunk): ApiHunk {
  return {
    ...toHunkRef(hunk),
    lines: hunk.lines,
  };
}

async function loadRepoAndThemes(cwd: string) {
  const repo = await readRepoIdentity(cwd);
  const themes = await loadThemes(repo.root);
  return { repo, themes };
}

/** A hosted document copied for refresh names a file that only existed where it was written. */
async function loadPreviousDocument(
  data: string | ReviewDocument,
  document: ReviewDocument,
): Promise<ReviewDocument | undefined> {
  if (typeof data !== "string" || !document.previous) return undefined;

  const previousPath = join(dirname(data), document.previous);
  try {
    return await loadDocument(previousPath);
  } catch (error) {
    if (error instanceof Error && "code" in error && error.code === "ENOENT") return undefined;
    throw error;
  }
}

export async function pinReviewSource(
  cwd: string,
  data: string | ReviewDocument,
): Promise<PinnedRange> {
  const document = typeof data === "string" ? await loadDocument(data) : data;
  return pinRange(cwd, document.source.baseRef, document.source.headRef);
}

async function openDiff(
  cwd: string,
  document: ReviewDocument,
  range: PinnedRange,
): Promise<ReviewContext> {
  const { files, coverage } = await coverReview(cwd, document, range, { generated: true });
  return {
    cwd,
    document,
    resolved: {
      baseRef: document.source.baseRef,
      headRef: document.source.headRef,
      baseSha: range.baseSha,
      headSha: range.headSha,
      mergeBaseSha: range.mergeBaseSha,
    },
    files,
    coverage,
    mergeBaseSha: range.mergeBaseSha,
  };
}

/** Pass the path when there is a file: the `previous` review resolves next to it. */
export async function openReview(
  cwd: string,
  data: string | ReviewDocument,
  pin?: PinnedRange,
): Promise<FullReviewContext> {
  const document = typeof data === "string" ? await loadDocument(data) : data;
  const range = pin ?? (await pinRange(cwd, document.source.baseRef, document.source.headRef));

  // Independent git reads run together: one git spawn costs about 100 ms on Windows.
  const [diff, pins, commits, { repo, themes }, previous] = await Promise.all([
    openDiff(cwd, document, range),
    staleCommentPins(cwd, document, range),
    listCommits(cwd, range.baseSha, range.headSha),
    loadRepoAndThemes(cwd),
    loadPreviousDocument(data, document),
  ]);

  return {
    ...diff,
    ...(previous ? { previous } : {}),
    repo,
    staleCommentPins: pins,
    commits,
    themes,
  };
}

function isSkippableGroup(
  paths: readonly string[],
  digestByPath: ReadonlyMap<string, DigestFile>,
): boolean {
  if (paths.length === 0) return false;

  const files = paths
    .map((path) => digestByPath.get(path))
    .filter((file): file is DigestFile => file !== undefined);
  if (files.length !== paths.length) return false;

  if (files.every((file) => isLockfilePath(file.path) || isMechanicalFile(file))) return true;
  if (files.every((file) => file.mirrorOf !== undefined)) return true;

  if (files.length < 2 || !files.some((file) => file.mirrorOf !== undefined)) return false;
  const mirrorOrigins = new Set(files.map((file) => file.mirrorOf ?? file.path));
  return mirrorOrigins.size === 1;
}

function compareGroupOrder(left: ReviewGroup, right: ReviewGroup): number {
  return left.suggestedOrder - right.suggestedOrder || left.id.localeCompare(right.id);
}

function fileHunkKeys(hunks: readonly LiveHunk[]): Record<string, string[]> {
  const byPath = new Map<string, string[]>();
  for (const hunk of hunks) {
    const key = hunkKey(hunk);
    const list = byPath.get(hunk.path);
    if (list === undefined) byPath.set(hunk.path, [key]);
    else list.push(key);
  }
  return Object.fromEntries(byPath);
}

function serializeReviewGroup(
  covered: GroupCoverage,
  digestByPath: ReadonlyMap<string, DigestFile>,
): ApiReview["groups"][number] {
  const { group, hunks, stale } = covered;
  const delta = lineDelta(hunks.flatMap((hunk) => hunk.lines));
  const groupFiles = [...new Set(hunks.map((hunk) => hunk.path))];

  return {
    id: group.id,
    title: group.title,
    why: group.why,
    summary: group.summary,
    ...(group.attention ? { attention: group.attention } : {}),
    questions: group.questions ?? [],
    dependsOn: group.dependsOn ?? [],
    part: group.part,
    sources: groupSourceIds(group),
    suggestedOrder: group.suggestedOrder,
    staleCount: stale.length,
    added: delta.added,
    removed: delta.removed,
    skippable: isSkippableGroup(groupFiles, digestByPath),
    files: groupFiles,
    fileHunks: fileHunkKeys(hunks),
  };
}

export function reviewPayload(ctx: FullReviewContext): ApiReview {
  const {
    document,
    repo,
    resolved,
    files,
    coverage,
    staleCommentPins: pins,
    commits,
    themes,
  } = ctx;

  const lockfiles = lockfileFiles(files);
  const digest = buildDigest(files);
  const digestByPath = new Map(digest.files.map((entry) => [entry.path, entry]));
  const sortedGroups = coverage.groups
    .slice()
    .sort((left, right) => compareGroupOrder(left.group, right.group));

  return {
    document: storedDocument(document),
    repo,
    resolved,
    coverage: {
      unassignedCount: coverage.unassigned.length,
      staleCount: coverage.stale.length,
    },
    groups: sortedGroups.map((entry) => serializeReviewGroup(entry, digestByPath)),
    buckets: summarizeBuckets(digest.files),
    unassigned: {
      hunkCount: coverage.unassigned.length,
      files: [...new Set(coverage.unassigned.map((hunk) => hunk.path))],
      fileHunks: fileHunkKeys(coverage.unassigned),
    },
    lockfiles: {
      fileCount: lockfiles.length,
      files: lockfiles.map((file) => file.path),
    },
    staleSources: pins,
    files: files.map((file) => ({
      path: file.path,
      ...(file.oldPath ? { oldPath: file.oldPath } : {}),
      ...(file.relocation ? { relocation: file.relocation } : {}),
      status: file.status,
    })),
    skipped: files
      .filter((file) => file.binary && !file.image)
      .map((file) => ({ path: file.path, reason: "binary" as const })),
    commits,
    themes: themes.map(({ source, theme }) => ({ source, theme })),
  };
}

export function reviewProblems(ctx: FullReviewContext): string[] {
  return [
    ...coverageErrors(ctx.coverage),
    ...sourceCitationErrors(ctx.document),
    ...commentPinErrors(ctx.staleCommentPins),
    ...legacyLookForErrors(ctx.document),
  ];
}

function groupFilePatch(
  file: DiffFile,
  fileHunks: LiveHunk[],
  isLockfile: boolean,
  deferLockfile: boolean,
): string {
  if (deferLockfile && isLockfile) return "";
  if (file.image) return file.headerPatch;
  return filePatchFromGit(file, fileHunks);
}

function serializeGroupFile(
  file: DiffFile,
  fileHunks: LiveHunk[],
  deferLockfile: boolean,
): ApiGroupFile {
  const isLockfile = isLockfilePath(file.path) && !file.binary && !file.image;
  const [onlyHunk] = file.hunks;
  const isBare = !file.image && !file.relocation && onlyHunk?.lines.length === 0;

  return {
    path: file.path,
    ...(file.oldPath ? { oldPath: file.oldPath } : {}),
    ...(file.relocation ? { relocation: file.relocation } : {}),
    ...(isBare ? { bareChange: onlyHunk.header } : {}),
    ...(file.added !== undefined ? { added: file.added } : {}),
    ...(file.removed !== undefined ? { removed: file.removed } : {}),
    kind: file.image ? "image" : isLockfile ? "lockfile" : "text",
    status: file.status,
    patch: groupFilePatch(file, fileHunks, isLockfile, deferLockfile),
    complete: file.hunks.length === fileHunks.length,
    hunks: fileHunks.map(serializeHunk),
  };
}

function serializeGroup(files: readonly DiffFile[], hunks: LiveHunk[]): ApiHunks {
  const { byPath } = indexFiles(files);
  const grouped = new Map<string, { file: DiffFile; hunks: LiveHunk[] }>();

  for (const hunk of hunks) {
    const existing = grouped.get(hunk.path);
    if (existing) {
      existing.hunks.push(hunk);
      continue;
    }

    const file = byPath.get(hunk.path);
    if (file) grouped.set(hunk.path, { file, hunks: [hunk] });
  }

  return {
    files: [...grouped.values()].map(({ file, hunks: fileHunks }) =>
      serializeGroupFile(file, fileHunks, true),
    ),
  };
}

export function hunksPayload(ctx: ReviewContext, groupId: string): ApiHunks {
  if (groupId === REVIEW_BUCKETS.unassigned) {
    return serializeGroup(ctx.files, ctx.coverage.unassigned);
  }
  if (groupId === REVIEW_BUCKETS.lockfiles) {
    return {
      files: lockfileFiles(ctx.files).map((file) => serializeGroupFile(file, [], true)),
    };
  }

  const group = ctx.coverage.groups.find((entry) => entry.group.id === groupId);
  if (!group) throw new ApiError(404, `unknown group "${groupId}"`);

  return serializeGroup(ctx.files, group.hunks);
}

function resolveSidePath(file: DiffFile | undefined, path: string, side: FileSide): string {
  if (!file) return path;
  if (side === "old") return file.oldPath ?? file.path;
  return file.path;
}

function resolveSide(
  ctx: ReviewContext,
  path: string,
  side: FileSide,
  required: boolean,
): BlobSpec {
  const file = lookupFile(ctx.files, path);
  if (required && !file) throw new ApiError(404, `path is not in the live diff: ${path}`);

  if (file) {
    if (side === "old" && file.status === "added") {
      throw new ApiError(404, "file did not exist on the base side");
    }
    if (side === "new" && file.status === "deleted") {
      throw new ApiError(404, "file does not exist on the head side");
    }
  }

  return {
    ref: side === "old" ? ctx.mergeBaseSha : ctx.resolved.headSha,
    path: resolveSidePath(file, path, side),
  };
}

async function readCachedBlob(
  cwd: string,
  ref: string,
  path: string,
  blobs?: Map<string, Buffer | undefined>,
): Promise<Buffer> {
  const key = blobCacheKey(ref, path);
  if (blobs?.has(key)) {
    const cached = blobs.get(key);
    if (!cached) throw new Error(`blob not found: ${ref}:${path}`);
    return cached;
  }
  return readBlob(cwd, ref, path);
}

async function filePayload(
  ctx: ReviewContext,
  path: string,
  side: FileSide,
  cache?: RenderCache,
): Promise<ApiFile> {
  const { ref, path: resolvedPath } = resolveSide(ctx, path, side, true);
  try {
    const blob = await readCachedBlob(ctx.cwd, ref, resolvedPath, cache?.blobs);
    return {
      path: resolvedPath,
      ref,
      side,
      content: blob.toString("utf8"),
    };
  } catch (error) {
    throw new ApiError(404, error instanceof Error ? error.message : "file not found");
  }
}

async function blamePayload(ctx: ReviewContext, path: string, side: FileSide): Promise<ApiBlame> {
  const { ref, path: resolvedPath } = resolveSide(ctx, path, side, true);
  try {
    const blame = await blameFile(ctx.cwd, ref, resolvedPath);
    // A run built from full blame lines also holds the text of its first line. Name the fields to send.
    const runs = groupBlameRuns(blame).map(
      ({ sha, author, timestamp, summary, lineNumber, lines }) => ({
        sha,
        author,
        timestamp,
        summary,
        lineNumber,
        lines,
      }),
    );
    return { runs, content: blame.map((line) => line.text).join("\n") };
  } catch (error) {
    throw new ApiError(404, error instanceof Error ? error.message : "blame not available");
  }
}

async function imagePayload(
  ctx: ReviewContext,
  path: string,
  side: FileSide,
  cache?: RenderCache,
): Promise<BytesSnapshot> {
  if (!isImagePath(path)) throw new ApiError(404, "path is not an image");

  // An image outside the diff is read at the same commits: a changed Markdown file can show it.
  const { ref, path: resolvedPath } = resolveSide(ctx, path, side, false);
  const getCommonDir = () => {
    if (!cache) return gitCommonDir(ctx.cwd);
    cache.commonDir ??= gitCommonDir(ctx.cwd);
    return cache.commonDir;
  };

  try {
    const rawBlob = await readCachedBlob(ctx.cwd, ref, resolvedPath, cache?.blobs);
    const resolved = await resolveImageBlob(ctx.cwd, resolvedPath, rawBlob, getCommonDir);
    if (!resolved.ok) {
      throw new ApiError(404, `Git LFS object sha256:${resolved.oid} is not in this clone`);
    }
    return { encoding: "bytes", mediaType: resolved.mediaType, body: resolved.bytes };
  } catch (error) {
    if (error instanceof ApiError) throw error;
    throw new ApiError(404, error instanceof Error ? error.message : "image not found");
  }
}

export function resourceBlobSpec(ctx: ReviewContext, resource: ApiResource): BlobSpec | undefined {
  if (resource.kind !== "file" && (resource.kind !== "image" || !isImagePath(resource.path))) {
    return undefined;
  }

  try {
    return resolveSide(ctx, resource.path, resource.side, resource.kind === "file");
  } catch (error) {
    if (error instanceof ApiError) return undefined;
    throw error;
  }
}

const hunksByGroup = (coverage: ReviewCoverage) =>
  new Map(coverage.groups.map((entry) => [entry.group.id, entry.hunks]));

async function renderReviewResource(
  ctx: FullReviewContext,
  review: ApiReview,
): Promise<JsonSnapshot> {
  if (!ctx.previous) return { encoding: "json", body: review };

  let codeChanges: CodeChanges | undefined;
  if (ctx.previous.source.baseSha && ctx.previous.source.headSha) {
    try {
      const previousFiles = await readDiff(
        ctx.cwd,
        ctx.previous.source.baseSha,
        ctx.previous.source.headSha,
        { moved: false, generated: false },
      );
      codeChanges = {
        delta: matchHunks(previousFiles, ctx.files),
        groups: hunksByGroup(ctx.coverage),
        previousGroups: hunksByGroup(joinCoverage(ctx.previous, flattenHunks(previousFiles))),
      };
    } catch (error) {
      if (!(error instanceof GitError)) throw error;
    }
  }

  return {
    encoding: "json",
    body: { ...review, changes: changesPayload(ctx.previous, ctx.document, codeChanges) },
  };
}

async function renderPatchResource(ctx: ReviewContext, path: string): Promise<JsonSnapshot> {
  const file = lookupFile(ctx.files, path);
  if (!file) throw new ApiError(404, `path is not in the live diff: ${path}`);
  if (!isLockfilePath(file.path) || file.binary || file.image) {
    throw new ApiError(404, "path is not a deferred lockfile");
  }

  let liveFile: DiffFile | undefined;
  try {
    liveFile = await readPathDiff(
      ctx.cwd,
      ctx.resolved.baseSha,
      ctx.resolved.headSha,
      file.path,
      file.oldPath,
    );
  } catch (error) {
    throw new ApiError(404, error instanceof Error ? error.message : "diff not available");
  }

  if (!liveFile) throw new ApiError(404, `no live diff for ${path}`);
  return { encoding: "json", body: serializeGroupFile(liveFile, liveFile.hunks, false) };
}

type DiffResource = Exclude<ApiResource, { kind: "review" | "agent-md" }>;

export async function renderResource(
  ctx: FullReviewContext,
  resource: ApiResource,
  cache?: RenderCache,
): Promise<Snapshot> {
  const getReview = () => {
    if (!cache) return reviewPayload(ctx);
    cache.review ??= reviewPayload(ctx);
    return cache.review;
  };

  switch (resource.kind) {
    case "review":
      return renderReviewResource(ctx, getReview());

    case "agent-md": {
      const body = agentMd(getReview(), resource);
      if (body === null) {
        const label = resource.target === "group" ? resource.group : "overview";
        throw new ApiError(404, `unknown group "${label}"`);
      }
      return {
        encoding: "bytes",
        mediaType: AGENT_MD_MEDIA_TYPE,
        body: Buffer.from(body, "utf8"),
      };
    }

    default:
      return renderDiffResource(ctx, resource, cache);
  }
}

async function renderDiffResource(
  ctx: ReviewContext,
  resource: DiffResource,
  cache?: RenderCache,
): Promise<Snapshot> {
  switch (resource.kind) {
    case "hunks":
      return { encoding: "json", body: hunksPayload(ctx, resource.group) };

    case "file":
      return {
        encoding: "json",
        body: await filePayload(ctx, resource.path, resource.side, cache),
      };

    case "blame":
      return { encoding: "json", body: await blamePayload(ctx, resource.path, resource.side) };

    case "image":
      return imagePayload(ctx, resource.path, resource.side, cache);

    case "patch":
      return renderPatchResource(ctx, resource.path);
  }
}

/** Reads the document from disk on each call, so an edited review shows on reload. */
export async function renderPinned(
  cwd: string,
  dataPath: string,
  pin: PinnedRange,
  resource: ApiResource,
): Promise<Snapshot> {
  if (resource.kind === "review" || resource.kind === "agent-md") {
    return renderResource(await openReview(cwd, dataPath, pin), resource);
  }
  return renderDiffResource(await openDiff(cwd, await loadDocument(dataPath), pin), resource);
}

function shouldExportBlame(file: DiffFile, digestByPath: ReadonlyMap<string, DigestFile>): boolean {
  if (file.binary || file.image || file.generated || isLockfilePath(file.path)) return false;
  const digest = digestByPath.get(file.path);
  return digest === undefined || !isMechanicalFile(digest);
}

export function listResources(ctx: ReviewContext): ApiResource[] {
  const resources: ApiResource[] = [
    { kind: "review" },
    { kind: "agent-md", target: "overview" },
    { kind: "hunks", group: REVIEW_BUCKETS.unassigned },
    { kind: "hunks", group: REVIEW_BUCKETS.lockfiles },
    ...ctx.document.groups.flatMap((group): ApiResource[] => [
      { kind: "hunks", group: group.id },
      { kind: "agent-md", target: "group", group: group.id },
    ]),
  ];

  const digestByPath = new Map(buildDigest(ctx.files).files.map((entry) => [entry.path, entry]));

  for (const file of ctx.files) {
    if (file.image) {
      for (const side of sidesFor(file)) {
        resources.push({ kind: "image", path: file.path, side });
      }
      continue;
    }

    // The UI names a binary file and never opens it.
    if (file.binary) continue;

    if (isLockfilePath(file.path)) {
      resources.push({ kind: "patch", path: file.path });
    }

    const exportBlame = shouldExportBlame(file, digestByPath);
    for (const side of sidesFor(file)) {
      resources.push({ kind: "file", path: file.path, side });
      if (exportBlame) {
        resources.push({ kind: "blame", path: file.path, side });
      }
    }
  }

  return resources;
}

/**
 * What the changed Markdown files need beside their text, on both sides: the names on their code
 * fences, and the images in the repository that they show.
 */
export async function markdownAssets(
  ctx: ReviewContext,
  cache?: RenderCache,
): Promise<{ fences: string[]; images: ApiResource[] }> {
  const fences = new Set<string>();
  const images = new Map<string, ApiResource>();

  for (const file of ctx.files) {
    if (file.binary || !isMarkdownPath(file.path)) continue;

    for (const side of sidesFor(file)) {
      let payload: ApiFile;
      try {
        payload = await filePayload(ctx, file.path, side, cache);
      } catch (error) {
        if (isUnavailableSnapshot(error)) continue;
        throw error;
      }

      for (const info of fenceInfos(payload.content)) fences.add(info);

      for (const target of imageTargets(payload.content)) {
        const repoPath = repositoryPath(target, payload.path);
        if (repoPath && isImagePath(repoPath) && isSafePath(repoPath)) {
          images.set(`${side}:${repoPath}`, { kind: "image", path: repoPath, side });
        }
      }
    }
  }

  return { fences: [...fences], images: [...images.values()] };
}

function emptyListChange(): ApiListChange {
  return { added: [], removed: [] };
}

function diffStringLists(
  before: readonly string[] = [],
  after: readonly string[] = [],
): ApiListChange {
  const beforeSet = new Set(before);
  const afterSet = new Set(after);
  return {
    added: [...afterSet].filter((item) => !beforeSet.has(item)),
    removed: [...beforeSet].filter((item) => !afterSet.has(item)),
  };
}

type NoteChanges = Pick<ApiGroupChange, "focus" | "notes" | "fileNotes">;

const noNoteChanges = (): NoteChanges => ({
  focus: emptyListChange(),
  notes: emptyListChange(),
  fileNotes: emptyListChange(),
});

const fileNoteTexts = (group: ReviewGroup) =>
  Object.entries(group.fileNotes ?? {}).map(([path, note]) => `\`${path}\` ${note}`);

const sourceText = ({ label, title, gist = title }: Source) =>
  gist === undefined ? label : `**${label}** ${gist}`;
const partText = (part: { name: string; summary: string }) => `**${part.name}** ${part.summary}`;

/** Compares the text only: a note that moved with its line says the same. */
const diffNotes = (before: ReviewGroup, after: ReviewGroup): NoteChanges => ({
  focus: diffStringLists(
    before.focus?.map((range) => range.caption),
    after.focus?.map((range) => range.caption),
  ),
  notes: diffStringLists(
    before.notes?.map((note) => note.body),
    after.notes?.map((note) => note.body),
  ),
  fileNotes: diffStringLists(fileNoteTexts(before), fileNoteTexts(after)),
});

function diffTextFields(
  before: { title?: string; summary?: string; why?: string },
  after: { title?: string; summary?: string; why?: string },
): ApiTextChanges {
  const changes: ApiTextChanges = {};
  for (const field of ["title", "summary", "why"] as const) {
    const beforeValue = before[field] ?? "";
    const afterValue = after[field] ?? "";
    if (beforeValue !== afterValue) {
      changes[field] = { before: beforeValue, after: afterValue };
    }
  }
  return changes;
}

function diffAttention(before?: Attention, after?: Attention): ApiAttentionChange | undefined {
  if (!after) {
    return before ? { before, after: null } : undefined;
  }
  if (before?.kind === after.kind && before.note === after.note) {
    return undefined;
  }
  return { before: before ?? null, after };
}

function sortReviewGroups(groups: readonly ReviewGroup[]): ReviewGroup[] {
  return groups.slice().sort(compareGroupOrder);
}

function hunkKeySet(hunks: readonly LiveHunk[]): Set<string> {
  return new Set(hunks.map(hunkKey));
}

/** A directory ref lists the live paths it holds: the ones `groupsHoldingPath` gives this group. */
function resolveGroupPaths(
  group: ReviewGroup,
  document: ReviewDocument,
  liveHunks?: readonly LiveHunk[],
): string[] {
  const livePaths = liveHunks ? [...new Set(liveHunks.map((hunk) => hunk.path))] : undefined;
  const resolved = new Set<string>();

  for (const ref of group.hunkRefs) {
    if (!isDirHunkRef(ref)) {
      resolved.add(ref.path);
      continue;
    }

    if (!livePaths) {
      resolved.add(ref.dir);
      continue;
    }

    for (const path of livePaths) {
      if (path.startsWith(ref.dir) && groupsHoldingPath(document.groups, path).includes(group)) {
        resolved.add(path);
      }
    }
  }

  return [...resolved];
}

function hasGroupChanged(change: ApiGroupChange): boolean {
  if (change.state === "added") return true;
  if (Object.keys(change.text).length > 0) return true;
  if (change.attention) return true;
  const lists = [change.questions, change.focus, change.notes, change.fileNotes, change.files];
  if (lists.some((list) => list.added.length > 0 || list.removed.length > 0)) return true;
  return Object.values(change.hunks ?? {}).some((count) => count > 0);
}

/** Compare a review with the one it was refreshed from. Groups match by id. */
export function changesPayload(
  previous: ReviewDocument,
  current: ReviewDocument,
  code: CodeChanges | undefined,
): ApiChanges {
  const delta = code?.delta;
  const hunkSets = delta
    ? {
        added: hunkKeySet(delta.added),
        changed: hunkKeySet(delta.changed.map((match) => match.next)),
        reformat: hunkKeySet(delta.reformat.map((match) => match.next)),
        gone: hunkKeySet(delta.removed),
      }
    : undefined;

  const matched = delta ? [...delta.same, ...delta.changed, ...delta.reformat] : [];
  const liveBefore = delta
    ? [...matched.map((match) => match.previous), ...delta.removed]
    : undefined;
  const liveAfter = delta ? [...matched.map((match) => match.next), ...delta.added] : undefined;

  const previousGroups = new Map(previous.groups.map((group) => [group.id, group]));
  const currentGroupIds = new Set(current.groups.map((group) => group.id));
  const groups: ApiGroupChange[] = [];

  for (const group of sortReviewGroups(current.groups)) {
    const previousGroup = previousGroups.get(group.id);
    const uniqueHunkKeys = code ? [...hunkKeySet(code.groups.get(group.id) ?? [])] : undefined;
    const hunks =
      uniqueHunkKeys && hunkSets
        ? {
            new: uniqueHunkKeys.filter((key) => hunkSets.added.has(key)).length,
            changed: uniqueHunkKeys.filter((key) => hunkSets.changed.has(key)).length,
            reformat: uniqueHunkKeys.filter((key) => hunkSets.reformat.has(key)).length,
            gone: [...hunkKeySet(code?.previousGroups.get(group.id) ?? [])].filter((key) =>
              hunkSets.gone.has(key),
            ).length,
          }
        : undefined;

    const attention = diffAttention(previousGroup?.attention, group.attention);
    const files = previousGroup
      ? diffStringLists(
          resolveGroupPaths(previousGroup, previous, liveBefore),
          resolveGroupPaths(group, current, liveAfter),
        )
      : emptyListChange();

    const groupChange: ApiGroupChange = {
      id: group.id,
      state: previousGroup ? "kept" : "added",
      title: group.title,
      text: previousGroup ? diffTextFields(previousGroup, group) : {},
      ...(attention ? { attention } : {}),
      questions: diffStringLists(previousGroup?.questions, group.questions),
      ...(previousGroup ? diffNotes(previousGroup, group) : noNoteChanges()),
      files,
      ...(hunks ? { hunks } : {}),
    };

    if (hasGroupChanged(groupChange)) groups.push(groupChange);
  }

  for (const group of sortReviewGroups(previous.groups)) {
    if (currentGroupIds.has(group.id)) continue;
    groups.push({
      id: group.id,
      state: "removed",
      title: group.title,
      text: {},
      questions: emptyListChange(),
      ...noNoteChanges(),
      files: emptyListChange(),
    });
  }

  return {
    since: { baseSha: previous.source.baseSha, headSha: previous.source.headSha },
    text: diffTextFields(previous, current),
    lookFor: diffStringLists(previous.lookFor, current.lookFor),
    sources: diffStringLists(previous.sources?.map(sourceText), current.sources?.map(sourceText)),
    parts: diffStringLists(previous.parts?.map(partText), current.parts?.map(partText)),
    groups,
    ...(delta
      ? {
          hunks: {
            new: delta.added.length,
            changed: delta.changed.length,
            reformat: delta.reformat.length,
            gone: delta.removed.length,
          },
        }
      : {}),
  };
}

export const snapshotJson = (body: unknown) => `${JSON.stringify(body)}\n`;

/** 404 (and transient git failures) mean the live object moved. Skip it in export. 400 is a bad request, not a skip. */
export function isUnavailableSnapshot(error: unknown): boolean {
  if (error instanceof ApiError) return error.status === 404;
  return error instanceof GitError;
}
