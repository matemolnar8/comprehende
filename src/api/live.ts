import { dirname, join } from "node:path";
import { loadDocument } from "../review/load.ts";
import { blameFile } from "../git/blame.ts";
import { blobCacheKey, readBlob, resolveImageBlob, type BlobSpec } from "../git/blob.ts";
import { fileLanguage, filePatchFromGit, readDiff, readPathDiff, toHunkRef } from "../git/diff.ts";
import { GitError } from "../git/exec.ts";
import { listCommits } from "../git/log.ts";
import { gitCommonDir, pinRange, readRepoIdentity, type PinnedRange } from "../git/repo.ts";
import { coverReview, coverageErrors, type ReviewCoverage } from "../review/coverage.ts";
import {
  buildDigest,
  isMechanicalFile,
  summarizeBuckets,
  type DigestFile,
} from "../review/digest.ts";
import { commentPinErrors, staleCommentPins, type StaleCommentPin } from "../review/pins.ts";
import { matchHunks } from "../review/refresh.ts";
import { storedDocument } from "../review/write.ts";
import { lineDelta } from "../schema/hunk-meta.ts";
import { isImagePath } from "../schema/image.ts";
import { isLockfilePath } from "../schema/lockfile.ts";
import { legacyLookForErrors } from "../schema/review.ts";
import { groupSourceIds, sourceCitationErrors } from "../schema/source.ts";
import type { DiffFile, LiveHunk, ReviewDocument } from "../schema/types.ts";
import { AGENT_MD_MEDIA_TYPE, agentMd } from "./agent-md.ts";
import { changesPayload, type CodeChanges } from "./changes.ts";
import { ApiError } from "./error.ts";
import { fenceInfos, imageTargets, isMarkdownPath, repositoryPath } from "./markdown.ts";
import { isSafePath, type ApiResource } from "./paths.ts";
import type {
  ApiBlame,
  ApiChanges,
  ApiFile,
  ApiHunk,
  ApiHunks,
  ApiGroupFile,
  ApiReview,
  FileSide,
} from "./types.ts";
import { REVIEW_BUCKETS } from "./types.ts";
import { loadThemes, type LoadedTheme } from "./theme.ts";

export type JsonSnapshot = {
  encoding: "json";
  body: unknown;
};

export type BytesSnapshot = {
  encoding: "bytes";
  mediaType: string;
  body: Uint8Array;
};

export type Snapshot = JsonSnapshot | BytesSnapshot;

/** Optional per-export cache of pre-loaded blobs and shared derived values. */
export type RenderCache = {
  blobs?: Map<string, Buffer | undefined>;
  review?: ApiReview;
  commonDir?: Promise<string>;
};

type DiffFileIndex = {
  byPath: Map<string, DiffFile>;
  byOldPath: Map<string, DiffFile>;
};

const diffFileIndexes = new WeakMap<readonly DiffFile[], DiffFileIndex>();

function diffFileIndex(files: readonly DiffFile[]): DiffFileIndex {
  let index = diffFileIndexes.get(files);
  if (index === undefined) {
    const byPath = new Map<string, DiffFile>();
    const byOldPath = new Map<string, DiffFile>();
    for (const file of files) {
      if (!byPath.has(file.path)) {
        byPath.set(file.path, file);
      }
      if (file.oldPath !== undefined && !byOldPath.has(file.oldPath)) {
        byOldPath.set(file.oldPath, file);
      }
    }
    index = { byPath, byOldPath };
    diffFileIndexes.set(files, index);
  }
  return index;
}

function lookupDiffFile(files: readonly DiffFile[], path: string): DiffFile | undefined {
  const index = diffFileIndex(files);
  return index.byPath.get(path) ?? index.byOldPath.get(path);
}

export type ReviewContext = {
  cwd: string;
  document: ReviewDocument;
  /** The review this one was refreshed from, when its file is still there. */
  previous?: ReviewDocument;
  repo: ApiReview["repo"];
  resolved: ApiReview["resolved"];
  files: readonly DiffFile[];
  coverage: ReviewCoverage;
  staleCommentPins: StaleCommentPin[];
  mergeBaseSha: string;
  commits: ApiReview["commits"];
  themes: LoadedTheme[];
};

export async function pinReviewSource(
  cwd: string,
  data: string | ReviewDocument,
): Promise<PinnedRange> {
  const document = typeof data === "string" ? await loadDocument(data) : data;
  return pinRange(cwd, document.source.baseRef, document.source.headRef);
}

/** Pass the path when there is a file: the `previous` review resolves next to it. */
export async function openReview(
  cwd: string,
  data: string | ReviewDocument,
  pin?: PinnedRange,
): Promise<ReviewContext> {
  const document = typeof data === "string" ? await loadDocument(data) : data;
  const range = pin ?? (await pinRange(cwd, document.source.baseRef, document.source.headRef));
  // Independent git reads run together: one git spawn costs about 100 ms on Windows.
  const [{ files, coverage }, pins, commits, { repo, themes }, previous] = await Promise.all([
    coverReview(cwd, document, range),
    staleCommentPins(cwd, document, range),
    listCommits(cwd, range.baseSha, range.headSha),
    readRepoIdentity(cwd).then(async (repo) => ({ repo, themes: await loadThemes(repo.root) })),
    typeof data === "string" && document.previous !== undefined
      ? loadPrevious(join(dirname(data), document.previous))
      : undefined,
  ]);
  return {
    cwd,
    document,
    ...(previous === undefined ? {} : { previous }),
    repo,
    resolved: {
      baseRef: document.source.baseRef,
      headRef: document.source.headRef,
      range: document.source.range ?? `${document.source.baseRef}...${document.source.headRef}`,
      baseSha: range.baseSha,
      headSha: range.headSha,
    },
    files,
    coverage,
    staleCommentPins: pins,
    mergeBaseSha: range.mergeBaseSha,
    commits,
    themes,
  };
}

/** A hosted document copied for refresh names a file that only existed where it was written. */
async function loadPrevious(path: string): Promise<ReviewDocument | undefined> {
  try {
    return await loadDocument(path);
  } catch (error) {
    if (error instanceof Error && "code" in error && error.code === "ENOENT") {
      return undefined;
    }
    throw error;
  }
}

async function reviewChanges(ctx: ReviewContext): Promise<ApiChanges | undefined> {
  if (ctx.previous === undefined) {
    return undefined;
  }
  return changesPayload(ctx.previous, ctx.document, await codeChanges(ctx, ctx.previous));
}

async function codeChanges(
  ctx: ReviewContext,
  previous: ReviewDocument,
): Promise<CodeChanges | undefined> {
  const { baseSha, headSha } = previous.source;
  if (baseSha === undefined || headSha === undefined) {
    return undefined;
  }
  let before: readonly DiffFile[];
  try {
    before = await readDiff(ctx.cwd, baseSha, headSha);
  } catch (error) {
    if (error instanceof GitError) {
      return undefined;
    }
    throw error;
  }
  return {
    delta: matchHunks(before, ctx.files),
    groups: new Map(ctx.coverage.groups.map((group) => [group.group.id, group.hunks])),
  };
}

export function reviewPayload(ctx: ReviewContext): ApiReview {
  const { document, repo, resolved, files, coverage, staleCommentPins, commits, themes } = ctx;
  const lockfiles = lockfileFiles(files);
  const digest = buildDigest(files);
  const digestByPath = new Map(digest.files.map((item) => [item.path, item]));
  return {
    document: storedDocument(document),
    repo,
    resolved,
    coverage: {
      totalHunks: coverage.totalHunks,
      assignedHunks: coverage.assignedHunks,
      unassignedCount: coverage.unassigned.length,
      staleCount: coverage.stale.length,
      staleSourceCount: staleCommentPins.length,
    },
    groups: coverage.groups
      .slice()
      .sort(
        (a, b) =>
          a.group.suggestedOrder - b.group.suggestedOrder || a.group.id.localeCompare(b.group.id),
      )
      .map((group) => {
        const { added, removed } = hunksLineDelta(group.hunks);
        const groupFiles = uniquePaths(group.hunks);
        return {
          id: group.group.id,
          title: group.group.title,
          why: group.group.why,
          summary: group.group.summary,
          ...(group.group.attention === undefined ? {} : { attention: group.group.attention }),
          questions: group.group.questions ?? [],
          dependsOn: group.group.dependsOn ?? [],
          part: group.group.part,
          sources: groupSourceIds(group.group),
          suggestedOrder: group.group.suggestedOrder,
          hunkCount: group.hunks.length,
          staleCount: group.stale.length,
          added,
          removed,
          skippable: isSkippableGroup(group.group.id, groupFiles, digestByPath),
          files: groupFiles,
        };
      }),
    buckets: summarizeBuckets(digest.files),
    unassigned: {
      hunkCount: coverage.unassigned.length,
      files: uniquePaths(coverage.unassigned),
    },
    lockfiles: {
      fileCount: lockfiles.length,
      files: lockfiles.map((file) => file.path),
    },
    stale: coverage.stale,
    staleSources: staleCommentPins,
    files: files.map((file) => {
      const entry: ApiReview["files"][number] = {
        path: file.path,
        status: file.status,
        binary: file.binary,
        image: file.image,
        hunkCount: file.hunks.length,
      };
      if (file.oldPath !== undefined) {
        entry.oldPath = file.oldPath;
      }
      if (file.relocation !== undefined) {
        entry.relocation = file.relocation;
      }
      return entry;
    }),
    skipped: files
      .filter((file) => file.binary && !file.image)
      .map((file) => ({ path: file.path, reason: "binary" })),
    commits,
    themes: themes.map(({ source, theme }) => ({ source, theme })),
  };
}

export function reviewProblems(ctx: ReviewContext): string[] {
  return [
    ...coverageErrors(ctx.coverage),
    ...sourceCitationErrors(ctx.document),
    ...commentPinErrors(ctx.staleCommentPins),
    ...legacyLookForErrors(ctx.document),
  ];
}

export function hunksPayload(ctx: ReviewContext, groupId: string): ApiHunks {
  if (groupId === "") {
    throw new ApiError(400, "missing group");
  }
  if (groupId === REVIEW_BUCKETS.unassigned) {
    return serializeGroup(ctx.files, ctx.coverage.unassigned);
  }
  if (groupId === REVIEW_BUCKETS.lockfiles) {
    return serializeLockfiles(ctx.files);
  }
  const group = ctx.coverage.groups.find((item) => item.group.id === groupId);
  if (group === undefined) {
    throw new ApiError(404, `unknown group "${groupId}"`);
  }
  return serializeGroup(ctx.files, group.hunks);
}

export async function filePayload(
  ctx: ReviewContext,
  path: string,
  side: FileSide,
  cache?: RenderCache,
): Promise<ApiFile> {
  const { ref, path: lookup } = resolveSideLookup(ctx, path, side, true);
  try {
    const bytes = await readCachedBlob(ctx.cwd, ref, lookup, cache?.blobs);
    return {
      path: lookup,
      ref,
      side,
      content: bytes.toString("utf8"),
      language: fileLanguage(lookup),
    };
  } catch (error) {
    throw new ApiError(404, error instanceof Error ? error.message : "file not found");
  }
}

export async function blamePayload(
  ctx: ReviewContext,
  path: string,
  side: FileSide,
): Promise<ApiBlame> {
  const { ref, path: lookup } = resolveSideLookup(ctx, path, side, true);
  try {
    const lines = await blameFile(ctx.cwd, ref, lookup);
    return { path: lookup, ref, side, lines };
  } catch (error) {
    throw new ApiError(404, error instanceof Error ? error.message : "blame not available");
  }
}

export async function imagePayload(
  ctx: ReviewContext,
  path: string,
  side: FileSide,
  cache?: RenderCache,
): Promise<BytesSnapshot> {
  if (!isImagePath(path)) {
    throw new ApiError(404, "path is not an image");
  }
  // An image outside the diff is read at the same commits: a changed Markdown file can show it.
  const { ref, path: lookup } = resolveSideLookup(ctx, path, side, false);
  try {
    const raw = await readCachedBlob(ctx.cwd, ref, lookup, cache?.blobs);
    const blob = await resolveImageBlob(ctx.cwd, lookup, raw, () =>
      cachedCommonDir(ctx.cwd, cache),
    );
    if (!blob.ok) {
      throw new ApiError(404, `Git LFS object sha256:${blob.oid} is not in this clone`);
    }
    return { encoding: "bytes", mediaType: blob.mediaType, body: blob.bytes };
  } catch (error) {
    if (error instanceof ApiError) {
      throw error;
    }
    throw new ApiError(404, error instanceof Error ? error.message : "image not found");
  }
}

export function resourceBlobSpec(ctx: ReviewContext, resource: ApiResource): BlobSpec | undefined {
  if (resource.kind !== "file" && (resource.kind !== "image" || !isImagePath(resource.path))) {
    return undefined;
  }
  try {
    return resolveSideLookup(ctx, resource.path, resource.side, resource.kind === "file");
  } catch (error) {
    if (error instanceof ApiError) {
      return undefined;
    }
    throw error;
  }
}

export async function renderResource(
  ctx: ReviewContext,
  resource: ApiResource,
  cache?: RenderCache,
): Promise<Snapshot> {
  switch (resource.kind) {
    case "review": {
      const changes = await reviewChanges(ctx);
      const body = cachedReviewPayload(ctx, cache);
      return { encoding: "json", body: changes === undefined ? body : { ...body, changes } };
    }
    case "agent-md": {
      const body = agentMd(cachedReviewPayload(ctx, cache), resource);
      if (body === null) {
        const id = resource.target === "group" ? resource.group : "overview";
        throw new ApiError(404, `unknown group "${id}"`);
      }
      return { encoding: "bytes", mediaType: AGENT_MD_MEDIA_TYPE, body: Buffer.from(body, "utf8") };
    }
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
      return { encoding: "json", body: await patchPayload(ctx, resource.path) };
  }
}

export function listResources(ctx: ReviewContext): ApiResource[] {
  const resources: ApiResource[] = [
    { kind: "review" },
    { kind: "agent-md", target: "overview" },
    { kind: "hunks", group: REVIEW_BUCKETS.unassigned },
    { kind: "hunks", group: REVIEW_BUCKETS.lockfiles },
  ];
  for (const group of ctx.document.groups) {
    resources.push({ kind: "hunks", group: group.id });
    resources.push({ kind: "agent-md", target: "group", group: group.id });
  }
  for (const file of ctx.files) {
    if (file.image) {
      for (const side of sidesFor(file)) {
        resources.push({ kind: "image", path: file.path, side });
      }
      continue;
    }
    if (isLockfilePath(file.path) && !file.binary) {
      resources.push({ kind: "patch", path: file.path });
    }
    for (const side of sidesFor(file)) {
      resources.push({ kind: "file", path: file.path, side });
      resources.push({ kind: "blame", path: file.path, side });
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
    if (file.binary || !isMarkdownPath(file.path)) {
      continue;
    }
    for (const side of sidesFor(file)) {
      let payload: ApiFile;
      try {
        payload = await filePayload(ctx, file.path, side, cache);
      } catch (error) {
        if (isUnavailableSnapshot(error)) {
          continue;
        }
        throw error;
      }
      for (const info of fenceInfos(payload.content)) {
        fences.add(info);
      }
      for (const target of imageTargets(payload.content)) {
        const path = repositoryPath(target, payload.path);
        if (path !== undefined && isImagePath(path) && isSafePath(path)) {
          images.set(`${side}:${path}`, { kind: "image", path, side });
        }
      }
    }
  }
  return { fences: [...fences], images: [...images.values()] };
}

function sidesFor(file: DiffFile): FileSide[] {
  if (file.status === "added") {
    return ["new"];
  }
  if (file.status === "deleted") {
    return ["old"];
  }
  return ["old", "new"];
}

function serializeGroup(files: readonly DiffFile[], hunks: LiveHunk[]): ApiHunks {
  const { byPath } = diffFileIndex(files);
  const grouped = new Map<string, { file: DiffFile; hunks: LiveHunk[] }>();
  for (const hunk of hunks) {
    const existing = grouped.get(hunk.path);
    if (existing !== undefined) {
      existing.hunks.push(hunk);
      continue;
    }
    const file = byPath.get(hunk.path);
    if (file === undefined) {
      continue;
    }
    grouped.set(hunk.path, { file, hunks: [hunk] });
  }
  const serializedFiles = [...grouped.values()].map(({ file, hunks: fileHunks }) =>
    serializeGroupFile(file, fileHunks, true),
  );
  return { hunks: hunks.map(serializeHunk), files: serializedFiles };
}

function serializeLockfiles(files: readonly DiffFile[]): ApiHunks {
  const serializedFiles = lockfileFiles(files).map((file) => serializeGroupFile(file, [], true));
  return { hunks: [], files: serializedFiles };
}

function lockfileFiles(files: readonly DiffFile[]): DiffFile[] {
  return files.filter((file) => isLockfilePath(file.path) && !file.binary && !file.image);
}

async function patchPayload(ctx: ReviewContext, path: string): Promise<ApiGroupFile> {
  const file = findFile(ctx.files, path);
  if (!isLockfilePath(file.path) || file.binary || file.image) {
    throw new ApiError(404, "path is not a deferred lockfile");
  }
  const live = await readPathDiffSafe(ctx, file.path, file.oldPath);
  if (live === undefined) {
    throw new ApiError(404, `no live diff for ${path}`);
  }
  return serializeGroupFile(live, live.hunks, false);
}

async function readPathDiffSafe(
  ctx: ReviewContext,
  path: string,
  oldPath?: string,
): Promise<DiffFile | undefined> {
  try {
    return await readPathDiff(ctx.cwd, ctx.resolved.baseSha, ctx.resolved.headSha, path, oldPath);
  } catch (error) {
    throw new ApiError(404, error instanceof Error ? error.message : "diff not available");
  }
}

function serializeGroupFile(
  file: DiffFile,
  fileHunks: LiveHunk[],
  deferLockfile: boolean,
): ApiGroupFile {
  const lockfile = isLockfilePath(file.path) && !file.binary && !file.image;
  const deferred = deferLockfile && lockfile;
  const next: ApiGroupFile = {
    path: file.path,
    kind: file.image ? "image" : lockfile ? "lockfile" : "text",
    status: file.status,
    patch: deferred ? "" : file.image ? file.headerPatch : filePatchFromGit(file, fileHunks),
    complete: file.hunks.length === fileHunks.length,
    hunks: fileHunks.map(serializeHunk),
  };
  if (file.oldPath !== undefined) {
    next.oldPath = file.oldPath;
  }
  if (file.relocation !== undefined) {
    next.relocation = file.relocation;
  }
  if (file.added !== undefined) {
    next.added = file.added;
  }
  if (file.removed !== undefined) {
    next.removed = file.removed;
  }
  return next;
}

function serializeHunk(hunk: LiveHunk): ApiHunk {
  return {
    ...toHunkRef(hunk),
    header: hunk.header,
    language: fileLanguage(hunk.path),
    lines: hunk.lines,
  };
}

function findFile(files: readonly DiffFile[], path: string): DiffFile {
  const file = lookupDiffFile(files, path);
  if (file === undefined) {
    throw new ApiError(404, `path is not in the live diff: ${path}`);
  }
  return file;
}

function resolveSideLookup(
  ctx: ReviewContext,
  path: string,
  side: FileSide,
  required: boolean,
): BlobSpec {
  const file = required ? findFile(ctx.files, path) : lookupDiffFile(ctx.files, path);
  if (file !== undefined) {
    assertSideExists(file, side);
  }
  const lookup =
    file === undefined ? path : side === "old" ? (file.oldPath ?? file.path) : file.path;
  const ref = side === "old" ? ctx.mergeBaseSha : ctx.resolved.headSha;
  return { ref, path: lookup };
}

function sideExists(file: DiffFile, side: FileSide): boolean {
  return !(
    (side === "old" && file.status === "added") ||
    (side === "new" && file.status === "deleted")
  );
}

function assertSideExists(file: DiffFile, side: FileSide): void {
  if (!sideExists(file, side)) {
    throw new ApiError(
      404,
      side === "old"
        ? "file did not exist on the base side"
        : "file does not exist on the head side",
    );
  }
}

function cachedReviewPayload(ctx: ReviewContext, cache?: RenderCache): ApiReview {
  if (cache === undefined) {
    return reviewPayload(ctx);
  }
  cache.review ??= reviewPayload(ctx);
  return cache.review;
}

function cachedCommonDir(cwd: string, cache?: RenderCache): Promise<string> {
  if (cache === undefined) {
    return gitCommonDir(cwd);
  }
  cache.commonDir ??= gitCommonDir(cwd);
  return cache.commonDir;
}

async function readCachedBlob(
  cwd: string,
  ref: string,
  path: string,
  blobs?: Map<string, Buffer | undefined>,
): Promise<Buffer> {
  if (blobs !== undefined) {
    const key = blobCacheKey(ref, path);
    if (blobs.has(key)) {
      const cached = blobs.get(key);
      if (cached === undefined) {
        throw new Error(`blob not found: ${ref}:${path}`);
      }
      return cached;
    }
  }
  return readBlob(cwd, ref, path);
}

function uniquePaths(hunks: LiveHunk[]): string[] {
  return [...new Set(hunks.map((hunk) => hunk.path))];
}

function hunksLineDelta(hunks: readonly LiveHunk[]): { added: number; removed: number } {
  let added = 0;
  let removed = 0;
  for (const hunk of hunks) {
    const delta = lineDelta(hunk.lines);
    added += delta.added;
    removed += delta.removed;
  }
  return { added, removed };
}

function isSkippableGroup(
  groupId: string,
  paths: readonly string[],
  digestByPath: ReadonlyMap<string, DigestFile>,
): boolean {
  if (paths.length === 0) {
    return false;
  }
  if (groupId === "mechanical" || /^mirrors?(?:-\d+)?$/.test(groupId)) {
    return true;
  }
  const files = paths
    .map((path) => digestByPath.get(path))
    .filter((file): file is DigestFile => file !== undefined);
  if (files.length !== paths.length) {
    return false;
  }
  if (files.every((file) => isLockfilePath(file.path) || isMechanicalFile(file))) {
    return true;
  }
  if (files.length >= 2) {
    const roots = new Set(files.map((file) => file.mirrorOf ?? file.path));
    if (roots.size === 1 && files.some((file) => file.mirrorOf !== undefined)) {
      return true;
    }
  }
  return false;
}

export function snapshotJson(body: unknown): string {
  return `${JSON.stringify(body)}\n`;
}

/** 404 (and transient git failures) mean the live object moved. Skip it in export. 400 is a bad request, not a skip. */
export function isUnavailableSnapshot(error: unknown): boolean {
  if (error instanceof ApiError) {
    return error.status === 404;
  }
  return error instanceof GitError;
}
