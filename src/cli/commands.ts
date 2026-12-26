import { copyFile, mkdir, rm, writeFile } from "node:fs/promises";
import { basename, dirname, join } from "node:path";
import {
  hunkIndexFromFiles,
  readDiff,
  readHunkIndex,
  readPathDiff,
  resolveSource,
} from "../git/diff.ts";
import { git } from "../git/exec.ts";
import { listNewSubjects } from "../git/log.ts";
import { defaultBaseRef, resolveCommitPair } from "../git/repo.ts";
import {
  anchorErrors,
  commentPinErrors,
  coverReview,
  coverageErrors,
  dirRefErrors,
  documentHasDirRef,
  fileNoteErrors,
  staleCommentPins,
} from "../review/coverage.ts";
import {
  BATCH_CHARS,
  buildPregroupDigest,
  digestAndSize,
  formatBatch,
  formatReadLine,
  formatSizeLine,
  readingPlan,
  type ReadingPlan,
} from "../review/batch.ts";
import {
  digestDirOf,
  formatDigest,
  isMechanicalFile,
  type ChangeDigest,
} from "../review/digest.ts";
import { readFacts } from "../review/facts.ts";
import { numberedPatch } from "../review/show.ts";
import {
  DRAFT_GROUP_STUB,
  DRAFT_PREGROUP_WHY,
  draftStubErrors,
  skeletonDocument,
} from "../review/draft.ts";
import {
  formatParseErrors,
  loadDocument,
  readDocumentText,
  resolveCliPath,
  reviewFileBody,
  writeDocument,
} from "../review/load.ts";
import { formatRefresh, legacyLookForLine, refreshDocument } from "../review/refresh.ts";
import { parseHunkRefString } from "../schema/identity.ts";
import { isLockfilePath } from "../schema/lockfile.ts";
import {
  legacyLookForErrors,
  parseReviewJsonForValidate,
  type PartialDraftTarget,
} from "../schema/review.ts";
import {
  shortSha,
  type DiffFile,
  type HunkIndex,
  type ReviewDocument,
  type ReviewSource,
} from "../schema/types.ts";
import type { ShowRequest, ShowTarget } from "./args.ts";

const MAX_SHOW_CONCURRENCY = 8;

async function resolveRefs(cwd: string, base?: string, head?: string) {
  return {
    baseRef: base ?? (await defaultBaseRef(cwd)),
    headRef: head ?? "HEAD",
  };
}

export function resolveOutPath(out: string | undefined, cwd: string): string {
  return resolveCliPath(out, cwd, "--out <dir>");
}

export async function cmdIndex(cwd: string, base?: string, head?: string): Promise<HunkIndex> {
  const { baseRef, headRef } = await resolveRefs(cwd, base, head);
  return readHunkIndex(cwd, baseRef, headRef);
}

export async function cmdReview(
  cwd: string,
  dataPath: string,
  base?: string,
  head?: string,
): Promise<{ document: ReviewDocument; index: HunkIndex }> {
  const index = await cmdIndex(cwd, base, head);
  await mkdir(dirname(dataPath), { recursive: true });
  await writeFile(dataPath, `${JSON.stringify(skeletonDocument(index), null, 2)}\n`);
  return { document: await loadDocument(dataPath), index };
}

async function validateLive(
  cwd: string,
  document: ReviewDocument,
  draft: PartialDraftTarget = document,
) {
  const resolved = await resolveSource(cwd, document.source.baseRef, document.source.headRef);
  const [{ files, coverage }, pins] = await Promise.all([
    coverReview(cwd, document, resolved, { moved: documentHasDirRef(document) }),
    staleCommentPins(cwd, document, resolved),
  ]);

  return {
    assignedHunks: coverage.assignedHunks,
    errors: [
      ...coverageErrors(coverage),
      ...dirRefErrors(coverage, files),
      ...anchorErrors(coverage),
      ...fileNoteErrors(coverage),
      ...commentPinErrors(pins),
      ...legacyLookForErrors(document),
      ...draftStubErrors(draft),
    ],
  };
}

export async function cmdValidate(
  cwd: string,
  dataPath: string,
): Promise<{ document: ReviewDocument; warnings: string[]; assignedHunks: number }> {
  const parsed = parseReviewJsonForValidate(await readDocumentText(dataPath));
  if (!parsed.ok) {
    const errors = [formatParseErrors(parsed.errors)];
    if (parsed.partial) {
      try {
        const live = await validateLive(cwd, parsed.partial.document, parsed.partial.draft);
        errors.push(...live.errors);
      } catch (error) {
        errors.push(error instanceof Error ? error.message : String(error));
      }
    }
    throw new Error(errors.join("\n\n"));
  }

  const { errors, assignedHunks } = await validateLive(cwd, parsed.document);
  if (errors.length > 0) throw new Error(errors.join("\n\n"));

  return { document: parsed.document, warnings: [], assignedHunks };
}

/** One line per file. No patch text. Group from this; fetch patch with show. */
export async function cmdDigest(cwd: string, base?: string, head?: string): Promise<string> {
  const { baseRef, headRef } = await resolveRefs(cwd, base, head);
  const { source, baseSha, headSha } = await resolveSource(cwd, baseRef, headRef);
  const plan = readingPlan(await readDiff(cwd, baseSha, headSha));
  const range = source.range ?? `${baseRef}...${headRef}`;
  return `${formatDigest(plan.digest, range, [formatReadLine(plan), formatSizeLine(plan)])}\n`;
}

function parseShowTarget(target: ShowTarget) {
  if (target.kind === "file") {
    return { raw: target.path, parsed: { kind: "file", path: target.path } as const };
  }

  const parsed = parseHunkRefString(target.ref);
  if (!parsed || parsed.kind === "dir") throw new Error(`invalid hunk ref: ${target.ref}`);
  return { raw: target.ref, parsed };
}

function targetPathKey(path: string, oldPath?: string): string {
  return `${path}\0${oldPath ?? ""}`;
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
  const { baseRef, headRef } = await resolveRefs(cwd, base, head);

  if (request.kind === "batch") {
    const [baseSha, headSha] = await resolveCommitPair(cwd, baseRef, headRef);
    return formatBatch(readingPlan(await readDiff(cwd, baseSha, headSha)), request.batch);
  }

  const parsedTargets = request.targets.map(parseShowTarget);
  const [baseSha, headSha] = await resolveCommitPair(cwd, baseRef, headRef);

  const uniquePaths = new Map<string, { path: string; oldPath?: string }>();
  for (const { parsed } of parsedTargets) {
    const oldPath = parsed.kind === "hunk" ? parsed.oldPath : undefined;
    const key = targetPathKey(parsed.path, oldPath);
    if (!uniquePaths.has(key)) {
      uniquePaths.set(key, oldPath ? { path: parsed.path, oldPath } : { path: parsed.path });
    }
  }

  const entries = [...uniquePaths.entries()];
  const filesByKey = new Map<string, DiffFile | undefined>();
  let nextIndex = 0;

  async function worker(): Promise<void> {
    while (nextIndex < entries.length) {
      const entry = entries[nextIndex++];
      if (!entry) break;
      const [key, target] = entry;
      const diffFile = await readPathDiff(cwd, baseSha, headSha, target.path, target.oldPath, {
        moved: false,
      });
      filesByKey.set(key, diffFile);
    }
  }

  const workerCount = Math.min(MAX_SHOW_CONCURRENCY, entries.length);
  await Promise.all(Array.from({ length: workerCount }, worker));

  return parsedTargets
    .map(({ raw, parsed }) => {
      const oldPath = parsed.kind === "hunk" ? parsed.oldPath : undefined;
      const file = filesByKey.get(targetPathKey(parsed.path, oldPath));
      if (!file) throw new Error(`no diff for path: ${parsed.path}`);

      if (parsed.kind === "file") return numberedPatch(file, file.hunks);

      const hunk = file.hunks.find(
        (candidate) =>
          candidate.oldStart === parsed.oldStart && candidate.newStart === parsed.newStart,
      );
      if (!hunk) throw new Error(`no hunk matches: ${raw}`);
      return numberedPatch(file, [hunk]);
    })
    .join("\n");
}

export type PregroupOptions = { digest?: boolean; budget?: number };

type DraftPregroup = {
  id: string;
  title: string;
  why: string;
  summary: string;
  suggestedOrder: number;
  hunkRefs: string[];
};

async function countUncommittedFiles(cwd: string): Promise<number> {
  try {
    const statusOutput = await git(cwd, ["status", "--porcelain"]);
    return statusOutput.split(/\r?\n/).filter((line) => line.trim() !== "").length;
  } catch {
    // Fall back to the plain empty-diff message when status cannot be read.
    return 0;
  }
}

async function emptyDiffMessage(cwd: string, range: string): Promise<string> {
  const uncommitted = await countUncommittedFiles(cwd);
  if (uncommitted === 0) {
    return `no committed diff in ${range}. Pass --base and --head for a range with changes.`;
  }
  const noun = uncommitted === 1 ? "file" : "files";
  return `no committed diff in ${range} (${uncommitted} uncommitted ${noun} in the work tree). Comprehende reviews commits only; commit the change or pass --base and --head.`;
}

function buildPregroupGroups(changeDigest: ChangeDigest): DraftPregroup[] {
  const mirrorRoots = new Set(
    changeDigest.files.flatMap((entry) => (entry.mirrorOf ? [entry.mirrorOf] : [])),
  );
  const mirrors = new Map<string, string[]>();
  const mechanical: string[] = [];
  const change: string[] = [];

  for (const entry of changeDigest.files) {
    if (isLockfilePath(entry.path)) continue;

    if (entry.mirrorOf || mirrorRoots.has(entry.path)) {
      const root = entry.mirrorOf ?? entry.path;
      let groupPaths = mirrors.get(root);
      if (!groupPaths) {
        groupPaths = [];
        mirrors.set(root, groupPaths);
      }
      groupPaths.push(entry.path);
    } else if (isMechanicalFile(entry)) {
      mechanical.push(digestDirOf(changeDigest, entry.path)?.dir ?? entry.path);
    } else {
      change.push(entry.path);
    }
  }

  const groups: DraftPregroup[] = [];
  function addGroup(id: string, title: string, why: string, refs: string[]): void {
    groups.push({
      id,
      title,
      why,
      summary: DRAFT_GROUP_STUB,
      suggestedOrder: groups.length,
      hunkRefs: [...new Set(refs)],
    });
  }

  if (change.length > 0 || (mirrors.size === 0 && mechanical.length === 0)) {
    addGroup("change", "Change", DRAFT_PREGROUP_WHY.change, change);
  }

  let mirrorIndex = 1;
  for (const [root, paths] of mirrors) {
    addGroup(
      `mirrors-${mirrorIndex++}`,
      "Same change in several files",
      DRAFT_PREGROUP_WHY.mirror(root),
      paths,
    );
  }

  if (mechanical.length > 0) {
    addGroup("mechanical", "Mechanical", DRAFT_PREGROUP_WHY.mechanical, mechanical);
  }

  return groups;
}

function batchFilesDir(dataPath: string): string {
  return join(dirname(dataPath), `${basename(dataPath, ".json")}.batches`);
}

async function writeBatchFiles(dataPath: string, plan: ReadingPlan): Promise<string[]> {
  const batchesDir = batchFilesDir(dataPath);
  await rm(batchesDir, { recursive: true, force: true });
  await mkdir(batchesDir, { recursive: true });
  return Promise.all(
    plan.batches.map(async (_batch, index) => {
      const filePath = join(batchesDir, `batch-${index + 1}.diff`);
      await writeFile(filePath, `${formatBatch(plan, index + 1)}\n`);
      return filePath;
    }),
  );
}

/**
 * Draft review.json from deterministic rules: clusters of files with the same change,
 * mechanical files (rename, copy, move, generated), and one change group for the rest. The size
 * is a guess from the lines a reviewer reads. The skill accepts, splits, and writes the prose.
 * When `options.digest` is true, also returns the digest with exact Git facts (inlining batch 1
 * when it fits, or writing batch files beside `dataPath` for parallel reads).
 */
export async function cmdPregroup(
  cwd: string,
  dataPath: string,
  base?: string,
  head?: string,
  options?: PregroupOptions,
): Promise<{ document: ReviewDocument; index: HunkIndex; digest?: string }> {
  const { baseRef, headRef } = await resolveRefs(cwd, base, head);
  const { source, baseSha, headSha } = await resolveSource(cwd, baseRef, headRef);
  const files = await readDiff(cwd, baseSha, headSha);

  if (files.length === 0) {
    const range = source.range ?? `${baseRef}...${headRef}`;
    throw new Error(await emptyDiffMessage(cwd, range));
  }

  const plan = options?.digest ? readingPlan(files, options.budget) : undefined;
  const { digest: changeDigest, size } = plan ?? digestAndSize(files);
  const groups = buildPregroupGroups(changeDigest);
  const index = hunkIndexFromFiles(source, files);

  await mkdir(dirname(dataPath), { recursive: true });
  const writeDraft = writeFile(
    dataPath,
    `${JSON.stringify({ ...skeletonDocument(index), size: size.size, source, groups }, null, 2)}\n`,
  );

  if (!plan) {
    await writeDraft;
    return { document: await loadDocument(dataPath), index };
  }

  const [, facts] = await Promise.all([
    writeDraft,
    readFacts(cwd, baseSha, headSha, files, changeDigest),
  ]);
  const document = await loadDocument(dataPath);
  const range = source.range ?? `${baseRef}...${headRef}`;
  const inlineAttempt = buildPregroupDigest(plan, range, { budget: options?.budget, facts });

  if (inlineAttempt.inline) {
    // Clear any stale batch directory left by a prior non-inline pregroup on the same dataPath.
    await rm(batchFilesDir(dataPath), { recursive: true, force: true });
    return { document, index, digest: inlineAttempt.text };
  }

  const batchFiles = await writeBatchFiles(dataPath, plan);
  return {
    document,
    index,
    digest: buildPregroupDigest(plan, range, {
      budget: options?.budget,
      facts,
      batchFiles,
    }).text,
  };
}

export type RefreshOptions = { budget?: number };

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
  base?: string,
  head?: string,
  options?: RefreshOptions,
): Promise<{ document: ReviewDocument; report: string; changed: boolean }> {
  const document = await loadDocument(dataPath);
  const previous = document.source;

  if (!previous.baseSha || !previous.headSha) {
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
    const lines = [
      `nothing to refresh: ${source.range} still resolves to ${shortSha(baseSha)}...${shortSha(headSha)}`,
      legacyLookForLine(document),
    ].filter(Boolean);
    return { document, report: lines.join("\n"), changed: false };
  }

  const [previousFiles, nextFiles] = await Promise.all([
    readDiff(cwd, previous.baseSha, previous.headSha),
    readDiff(cwd, baseSha, headSha),
  ]);
  const result = refreshDocument(document, previousFiles, nextFiles, source);

  const [commits, stalePinEntries] = await Promise.all([
    listNewSubjects(cwd, previous.headSha, baseSha, headSha),
    staleCommentPins(cwd, result.document, { baseSha, headSha }),
  ]);
  const stalePins = stalePinEntries.map((pin) => pin.id);

  const previousFileName = `${basename(dataPath, ".json")}.${shortSha(previous.headSha)}.json`;
  await copyFile(dataPath, join(dirname(dataPath), previousFileName));

  const refreshed = { ...result.document, previous: previousFileName };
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
  if (source.baseSha && source.baseSha !== live.baseSha) {
    moved.push(`base ${shortSha(source.baseSha)} -> ${shortSha(live.baseSha)}`);
  }
  if (source.headSha && source.headSha !== live.headSha) {
    moved.push(`head ${shortSha(source.headSha)} -> ${shortSha(live.headSha)}`);
  }

  if (moved.length === 0) return undefined;
  return `${moved.join(", ")} since this review was written. Run: comprehende refresh --data ${dataPath}`;
}
