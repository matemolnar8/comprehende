import { copyFile, mkdir, writeFile } from "node:fs/promises";
import { basename, dirname, join } from "node:path";
import {
  hunkIndexFromFiles,
  readDiff,
  readHunkIndex,
  readPathDiff,
  resolveSource,
} from "../git/diff.ts";
import { git } from "../git/exec.ts";
import { defaultBaseRef, resolveCommitPair } from "../git/repo.ts";
import { anchorErrors, fileNoteErrors } from "../review/anchors.ts";
import {
  coverReview,
  coverageErrors,
  dirRefErrors,
  documentHasDirRef,
} from "../review/coverage.ts";
import {
  BATCH_CHARS,
  digestAndSize,
  formatBatch,
  formatPregroupDigest,
  formatReadLine,
  formatSizeLine,
  readingPlan,
} from "../review/batch.ts";
import { digestDirOf, formatDigest, isMechanicalFile } from "../review/digest.ts";
import { DRAFT_GROUP_STUB, DRAFT_PREGROUP_WHY, draftStubErrors } from "../review/draft.ts";
import {
  formatParseErrors,
  loadDocument,
  readDocumentText,
  resolveCliPath,
} from "../review/load.ts";
import { commentPinErrors, staleCommentPins } from "../review/pins.ts";
import { numberedPatch } from "../review/show.ts";
import { formatRefresh, legacyLookForLine, refreshDocument } from "../review/refresh.ts";
import { skeletonDocument } from "../review/skeleton.ts";
import { reviewFileBody, writeDocument } from "../review/write.ts";
import { listNewSubjects } from "../git/log.ts";
import { parseHunkRefString } from "../schema/identity.ts";
import { isLockfilePath } from "../schema/lockfile.ts";
import { parseReviewJsonForValidate, type PartialDraftTarget } from "../schema/parse.ts";
import { legacyLookForErrors } from "../schema/review.ts";
import {
  shortSha,
  type DiffFile,
  type HunkIndex,
  type ReviewDocument,
  type ReviewSource,
} from "../schema/types.ts";
import type { ShowRequest } from "./args.ts";

export async function cmdIndex(
  cwd: string,
  base: string | undefined,
  head: string | undefined,
): Promise<HunkIndex> {
  const baseRef = base ?? (await defaultBaseRef(cwd));
  const headRef = head ?? "HEAD";
  return readHunkIndex(cwd, baseRef, headRef);
}

export function resolveOutPath(out: string | undefined, cwd: string): string {
  return resolveCliPath(out, cwd, "--out <dir>");
}

export async function cmdReview(
  cwd: string,
  dataPath: string,
  base: string | undefined,
  head: string | undefined,
): Promise<{ document: ReviewDocument; index: HunkIndex }> {
  const index = await cmdIndex(cwd, base, head);
  const skeleton = skeletonDocument(index);
  await mkdir(dirname(dataPath), { recursive: true });
  await writeFile(dataPath, `${JSON.stringify(skeleton, null, 2)}\n`);
  const document = await loadDocument(dataPath);
  return { document, index };
}

export async function cmdValidate(
  cwd: string,
  dataPath: string,
): Promise<{ document: ReviewDocument; warnings: string[]; assignedHunks: number }> {
  const parsed = parseReviewJsonForValidate(await readDocumentText(dataPath));
  if (!parsed.ok) {
    const errors = [formatParseErrors(parsed.errors)];
    if (parsed.partial !== undefined) {
      try {
        const live = await validateDocumentLive(cwd, parsed.partial.document, parsed.partial.draft);
        errors.push(...live.errors);
      } catch (error) {
        errors.push(error instanceof Error ? error.message : String(error));
      }
    }
    throw new Error(errors.join("\n\n"));
  }
  const { document } = parsed;
  const { errors, assignedHunks } = await validateDocumentLive(cwd, document);
  if (errors.length > 0) {
    throw new Error(errors.join("\n\n"));
  }
  return { document, warnings: [], assignedHunks };
}

async function validateDocumentLive(
  cwd: string,
  document: ReviewDocument,
  draft: PartialDraftTarget = document,
): Promise<{ errors: string[]; assignedHunks: number }> {
  const resolved = await resolveSource(cwd, document.source.baseRef, document.source.headRef);
  const [{ files, coverage }, pins] = await Promise.all([
    coverReview(cwd, document, resolved, { moved: documentHasDirRef(document) }),
    staleCommentPins(cwd, document, resolved),
  ]);
  const errors = [
    ...coverageErrors(coverage),
    ...dirRefErrors(coverage, files),
    ...anchorErrors(coverage),
    ...fileNoteErrors(coverage),
    ...commentPinErrors(pins),
    ...legacyLookForErrors(document),
    ...draftStubErrors(draft),
  ];
  return { errors, assignedHunks: coverage.assignedHunks };
}

/** One line per file. No patch text. Group from this; fetch patch with show. */
export async function cmdDigest(
  cwd: string,
  base: string | undefined,
  head: string | undefined,
): Promise<string> {
  const baseRef = base ?? (await defaultBaseRef(cwd));
  const headRef = head ?? "HEAD";
  const { source, baseSha, headSha } = await resolveSource(cwd, baseRef, headRef);
  const files = await readDiff(cwd, baseSha, headSha);
  const range = source.range ?? `${baseRef}...${headRef}`;
  const plan = readingPlan(files);
  return `${formatDigest(plan.digest, range, [formatReadLine(plan), formatSizeLine(plan)])}\n`;
}

const SHOW_CONCURRENCY = 8;

async function mapConcurrent<T, R>(
  items: readonly T[],
  limit: number,
  fn: (item: T) => Promise<R>,
): Promise<R[]> {
  const results: R[] = [];
  let next = 0;
  const workers = Array.from({ length: Math.min(limit, items.length) }, async () => {
    while (next < items.length) {
      const index = next++;
      const item = items[index];
      if (item !== undefined) {
        results[index] = await fn(item);
      }
    }
  });
  await Promise.all(workers);
  return results;
}

/**
 * Full patch for one or more files or hunks in order, with old and new line numbers. The detail
 * behind a digest line. `batch` prints one batch of the files a reviewer reads, sized to fit one
 * tool result.
 */
export async function cmdShow(
  cwd: string,
  base: string | undefined,
  head: string | undefined,
  request: ShowRequest,
): Promise<string> {
  const baseRef = base ?? (await defaultBaseRef(cwd));
  const headRef = head ?? "HEAD";
  if (request.kind === "batch") {
    const [baseSha, headSha] = await resolveCommitPair(cwd, baseRef, headRef);
    return formatBatch(readingPlan(await readDiff(cwd, baseSha, headSha)), request.batch);
  }
  const parsedTargets = request.targets.map((target) => {
    if (target.kind === "file") {
      return { raw: target.path, parsed: { kind: "file", path: target.path } as const };
    }
    const parsed = parseHunkRefString(target.ref);
    if (parsed === undefined || parsed.kind === "dir") {
      throw new Error(`invalid hunk ref: ${target.ref}`);
    }
    return { raw: target.ref, parsed };
  });
  const [baseSha, headSha] = await resolveCommitPair(cwd, baseRef, headRef);
  const uniquePairs = new Map<string, { path: string; oldPath?: string }>();
  for (const { parsed } of parsedTargets) {
    const oldPath = parsed.kind === "hunk" ? parsed.oldPath : undefined;
    const key = `${parsed.path}\0${oldPath ?? ""}`;
    if (!uniquePairs.has(key)) {
      uniquePairs.set(
        key,
        oldPath === undefined ? { path: parsed.path } : { path: parsed.path, oldPath },
      );
    }
  }
  const fetched = await mapConcurrent(
    [...uniquePairs.entries()],
    SHOW_CONCURRENCY,
    async ([key, target]) =>
      [
        key,
        await readPathDiff(cwd, baseSha, headSha, target.path, target.oldPath, { moved: false }),
      ] as const,
  );
  const filesByKey = new Map<string, DiffFile | undefined>(fetched);
  const patches: string[] = [];
  for (const { raw, parsed } of parsedTargets) {
    const oldPath = parsed.kind === "hunk" ? parsed.oldPath : undefined;
    const file = filesByKey.get(`${parsed.path}\0${oldPath ?? ""}`);
    if (file === undefined) {
      throw new Error(`no diff for path: ${parsed.path}`);
    }
    if (parsed.kind === "file") {
      patches.push(numberedPatch(file, file.hunks));
      continue;
    }
    const hunk = file.hunks.find(
      (item) => item.oldStart === parsed.oldStart && item.newStart === parsed.newStart,
    );
    if (hunk === undefined) {
      throw new Error(`no hunk matches: ${raw}`);
    }
    patches.push(numberedPatch(file, [hunk]));
  }
  return patches.join("\n");
}

export type PregroupOptions = {
  digest?: boolean;
  budget?: number;
};

/**
 * Draft review.json from deterministic rules: clusters of files with the same change,
 * mechanical files (rename, copy, move, generated), and one change group for the rest. The size
 * is a guess from the lines a reviewer reads. The skill accepts, splits, and writes the prose.
 * When `options.digest` is true, also returns the digest (inlining batch 1 when it fits).
 */
export async function cmdPregroup(
  cwd: string,
  dataPath: string,
  base: string | undefined,
  head: string | undefined,
  options?: PregroupOptions,
): Promise<{ document: ReviewDocument; index: HunkIndex; digest?: string }> {
  const baseRef = base ?? (await defaultBaseRef(cwd));
  const headRef = head ?? "HEAD";
  const { source, baseSha, headSha } = await resolveSource(cwd, baseRef, headRef);
  const files = await readDiff(cwd, baseSha, headSha);
  if (files.length === 0) {
    const range = source.range ?? `${baseRef}...${headRef}`;
    let uncommitted = 0;
    try {
      const status = await git(cwd, ["status", "--porcelain"]);
      uncommitted = status.split(/\r?\n/).filter((line) => line.trim() !== "").length;
    } catch {
      // Fall back to the plain empty-diff message when status cannot be read.
    }
    if (uncommitted > 0) {
      throw new Error(
        `no committed diff in ${range} (${uncommitted} uncommitted ${uncommitted === 1 ? "file" : "files"} in the work tree). Comprehende reviews commits only; commit the change or pass --base and --head.`,
      );
    }
    throw new Error(
      `no committed diff in ${range}. Pass --base and --head for a range with changes.`,
    );
  }
  const plan = options?.digest ? readingPlan(files, options.budget) : undefined;
  const { digest: changeDigest, size } = plan ?? digestAndSize(files);
  const digests = changeDigest.files;
  const mirrorRoots = new Set(
    digests
      .filter((digest) => digest.mirrorOf !== undefined)
      .map((digest) => digest.mirrorOf as string),
  );
  const mirrors = new Map<string, string[]>();
  const mechanical: string[] = [];
  const change: string[] = [];
  for (const digest of digests) {
    if (isLockfilePath(digest.path)) {
      continue;
    }
    if (digest.mirrorOf !== undefined || mirrorRoots.has(digest.path)) {
      const root = digest.mirrorOf ?? digest.path;
      const cluster = mirrors.get(root) ?? [];
      cluster.push(digest.path);
      mirrors.set(root, cluster);
      continue;
    }
    if (isMechanicalFile(digest)) {
      mechanical.push(digestDirOf(changeDigest, digest.path)?.dir ?? digest.path);
      continue;
    }
    change.push(digest.path);
  }
  const index = hunkIndexFromFiles(source, files);
  const skeleton = skeletonDocument(index);
  const groups: {
    id: string;
    title: string;
    why: string;
    summary: string;
    suggestedOrder: number;
    hunkRefs: string[];
  }[] = [];
  if (change.length > 0 || (mirrors.size === 0 && mechanical.length === 0)) {
    groups.push({
      id: "change",
      title: "Change",
      why: DRAFT_PREGROUP_WHY.change,
      summary: DRAFT_GROUP_STUB,
      suggestedOrder: 0,
      hunkRefs: change,
    });
  }
  for (const [n, [root, paths]] of [...mirrors].entries()) {
    groups.push({
      id: `mirrors-${n + 1}`,
      title: "Same change in several files",
      why: DRAFT_PREGROUP_WHY.mirror(root),
      summary: DRAFT_GROUP_STUB,
      suggestedOrder: groups.length,
      hunkRefs: [...new Set(paths)],
    });
  }
  if (mechanical.length > 0) {
    groups.push({
      id: "mechanical",
      title: "Mechanical",
      why: DRAFT_PREGROUP_WHY.mechanical,
      summary: DRAFT_GROUP_STUB,
      suggestedOrder: groups.length,
      hunkRefs: [...new Set(mechanical)],
    });
  }
  const document = { ...skeleton, size: size.size, source, groups };
  await mkdir(dirname(dataPath), { recursive: true });
  await writeFile(dataPath, `${JSON.stringify(document, null, 2)}\n`);
  const loaded = await loadDocument(dataPath);
  if (plan === undefined) {
    return { document: loaded, index };
  }
  const range = source.range ?? `${baseRef}...${headRef}`;
  return {
    document: loaded,
    index,
    digest: formatPregroupDigest(plan, range, options?.budget),
  };
}

export type RefreshOptions = {
  budget?: number;
};

/**
 * Carry an existing review over to the range's current commits. Refs follow their hunks,
 * refs whose hunk left the diff are dropped, and new hunks land in a draft update group.
 * The old document is kept beside it under its head SHA, and `previous` names that file.
 * Returns the report (inlining `new` and `changed` patches when they fit within `options.budget`);
 * `changed` is false when both commits are the ones the document names.
 */
export async function cmdRefresh(
  cwd: string,
  dataPath: string,
  base: string | undefined,
  head: string | undefined,
  options?: RefreshOptions,
): Promise<{ document: ReviewDocument; report: string; changed: boolean }> {
  const document = await loadDocument(dataPath);
  const previous = document.source;
  if (previous.baseSha === undefined || previous.headSha === undefined) {
    throw new Error(
      `refresh needs source.baseSha and source.headSha in ${dataPath}; an older comprehende wrote this document. Run pregroup again.`,
    );
  }
  const { source, baseSha, headSha } = await resolveSource(
    cwd,
    base ?? previous.baseRef,
    head ?? previous.headRef,
  );
  if (baseSha === previous.baseSha && headSha === previous.headSha) {
    return {
      document,
      report: [
        `nothing to refresh: ${source.range} still resolves to ${shortSha(baseSha)}...${shortSha(headSha)}`,
        legacyLookForLine(document),
      ]
        .filter((line) => line !== undefined)
        .join("\n"),
      changed: false,
    };
  }
  const previousFiles = await readDiff(cwd, previous.baseSha, previous.headSha);
  const nextFiles = await readDiff(cwd, baseSha, headSha);
  const result = refreshDocument(document, previousFiles, nextFiles, source);
  const commits = await listNewSubjects(cwd, previous.headSha, baseSha, headSha);
  const stalePins = (await staleCommentPins(cwd, result.document, { baseSha, headSha })).map(
    (pin) => pin.id,
  );
  const kept = `${basename(dataPath, ".json")}.${shortSha(previous.headSha)}.json`;
  await copyFile(dataPath, join(dirname(dataPath), kept));
  const refreshed = { ...result.document, previous: kept };
  await writeDocument(dataPath, refreshed);
  // Leave room for `cat review.json` in the same Refresh step-1 shell call.
  const budget = options?.budget ?? Math.max(0, BATCH_CHARS - reviewFileBody(refreshed).length);
  return {
    document: refreshed,
    report: formatRefresh(result, nextFiles, { commits, stalePins }, budget),
    changed: true,
  };
}

/** A note when the refs no longer resolve to the commits the document was written for. */
export function sourceDrift(
  source: ReviewSource,
  live: { baseSha: string; headSha: string },
  dataPath: string,
): string | undefined {
  const moved: string[] = [];
  if (source.baseSha !== undefined && source.baseSha !== live.baseSha) {
    moved.push(`base ${shortSha(source.baseSha)} -> ${shortSha(live.baseSha)}`);
  }
  if (source.headSha !== undefined && source.headSha !== live.headSha) {
    moved.push(`head ${shortSha(source.headSha)} -> ${shortSha(live.headSha)}`);
  }
  if (moved.length === 0) {
    return undefined;
  }
  return `${moved.join(", ")} since this review was written. Run: comprehende refresh --data ${dataPath}`;
}
