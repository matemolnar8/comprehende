import { existsSync, realpathSync } from "node:fs";
import { cp, mkdir, rm, writeFile } from "node:fs/promises";
import { availableParallelism } from "node:os";
import { basename, dirname, isAbsolute, join, relative, resolve, sep } from "node:path";
import { blobCacheKey, readBlobs, type BlobSpec } from "../git/blob.ts";
import { findPackageRoot } from "../package-root.ts";
import {
  isUnavailableSnapshot,
  listResources,
  markdownAssets,
  openReview,
  renderResource,
  resourceBlobSpec,
  snapshotJson,
  type RenderCache,
  type ReviewContext,
  type Snapshot,
} from "./live.ts";
import { apiFsRel, type ApiResource } from "./paths.ts";
import { highlightPathsFromFiles, unusedHighlighterChunkPaths } from "./shiki-langs.ts";
import { unusedShikiThemeChunkPaths } from "./shiki-themes.ts";

export type ExportOptions = { cwd: string; dataPath: string; outDir: string; uiRoot?: string };
export type ExportResult = { outDir: string; apiFiles: string[]; ctx: ReviewContext };

type ResourceEntry = { resource: ApiResource; rel: string };

const MAX_IN_FLIGHT_WRITES = 32;
const MAX_RENDER_WORKERS = 8;

async function preloadBlobs(
  ctx: ReviewContext,
  resources: readonly ApiResource[],
  blobs: Map<string, Buffer | undefined>,
): Promise<void> {
  const specs: BlobSpec[] = [];
  const queued = new Set<string>();

  for (const resource of resources) {
    const spec = resourceBlobSpec(ctx, resource);
    if (!spec) continue;

    const key = blobCacheKey(spec.ref, spec.path);
    if (blobs.has(key) || queued.has(key)) continue;

    queued.add(key);
    specs.push(spec);
  }

  if (specs.length === 0) return;

  const results = await readBlobs(ctx.cwd, specs);
  for (let i = 0; i < specs.length; i++) {
    const spec = specs[i];
    if (!spec) continue;
    blobs.set(blobCacheKey(spec.ref, spec.path), results[i]);
  }
}

function deduplicateResources(resources: readonly ApiResource[]): ResourceEntry[] {
  const seenPaths = new Set<string>();
  const unique: ResourceEntry[] = [];

  for (const resource of resources) {
    const rel = apiFsRel(resource);
    if (seenPaths.has(rel)) continue;
    seenPaths.add(rel);
    unique.push({ resource, rel });
  }

  return unique;
}

async function prepareOutDir(outDir: string): Promise<void> {
  await mkdir(outDir, { recursive: true });
  await Promise.all([
    rm(join(outDir, "assets"), { recursive: true, force: true }),
    rm(join(outDir, "api"), { recursive: true, force: true }),
  ]);
}

export async function exportStaticSite(options: ExportOptions): Promise<ExportResult> {
  const outDir = resolve(options.outDir);
  const uiRoot = resolve(options.uiRoot ?? join(findPackageRoot(), "dist/ui"));

  if (!existsSync(uiRoot)) {
    throw new Error(
      "UI is missing from this install. Reinstall comprehende from npm, or from a git checkout run `pnpm build`.",
    );
  }
  if (existsSync(join(outDir, ".git"))) {
    throw new Error(`refusing to write export into a git repository: ${outDir}`);
  }

  const opened = await openReview(options.cwd, options.dataPath);
  if (opened.repo.root !== null && isSameOrInside(outDir, opened.repo.root)) {
    throw new Error(`refusing to write export inside the git work tree: ${outDir}`);
  }

  const ctx: ReviewContext = { ...opened, repo: { ...opened.repo, root: null } };
  const baseResources = listResources(ctx);
  const blobs = new Map<string, Buffer | undefined>();
  const cache: RenderCache = { blobs };

  await Promise.all([prepareOutDir(outDir), preloadBlobs(ctx, baseResources, blobs)]);

  const assets = await markdownAssets(ctx, cache);
  // A Markdown file can show an image that is also a changed file.
  const resources = deduplicateResources([...baseResources, ...assets.images]);

  const [, excludedLangChunks, excludedThemeChunks] = await Promise.all([
    preloadBlobs(ctx, assets.images, blobs),
    unusedHighlighterChunkPaths(uiRoot, highlightPathsFromFiles(ctx.files), assets.fences),
    unusedShikiThemeChunkPaths(uiRoot),
  ]);
  const excludedChunks = new Set([...excludedLangChunks, ...excludedThemeChunks]);

  const [copyResult, writeResult] = await Promise.allSettled([
    cp(uiRoot, outDir, { recursive: true, filter: (src) => !excludedChunks.has(resolve(src)) }),
    writeResources(ctx, outDir, resources, cache),
  ]);

  if (copyResult.status === "rejected") throw copyResult.reason;
  if (writeResult.status === "rejected") throw writeResult.reason;

  return { outDir, apiFiles: writeResult.value, ctx };
}

async function writeResources(
  ctx: ReviewContext,
  outDir: string,
  resources: readonly ResourceEntry[],
  cache: RenderCache,
): Promise<string[]> {
  if (resources.length === 0) return [];

  const written = Array.from<string | undefined>({ length: resources.length });
  const dirReady = new Map<string, Promise<void>>();
  const inFlight = new Set<Promise<void>>();

  let failed = false;
  let writeError: unknown = undefined;
  let nextIndex = 0;

  function ensureDir(dir: string): Promise<void> {
    const existing = dirReady.get(dir);
    if (existing) return existing;

    const created = mkdir(dir, { recursive: true }).then(() => undefined);
    dirReady.set(dir, created);
    return created;
  }

  async function worker(): Promise<void> {
    while (!failed && nextIndex < resources.length) {
      const index = nextIndex++;
      const entry = resources[index];
      if (!entry) break;

      let snapshot: Snapshot;
      try {
        snapshot = await renderResource(ctx, entry.resource, cache);
      } catch (error) {
        if (isUnavailableSnapshot(error)) continue;
        failed = true;
        throw error;
      }

      while (inFlight.size >= MAX_IN_FLIGHT_WRITES) {
        await Promise.race(inFlight);
        if (failed) return;
      }
      if (failed) return;

      const absPath = join(outDir, ...entry.rel.split("/"));
      const payload =
        snapshot.encoding === "json" ? snapshotJson(snapshot.body) : Buffer.from(snapshot.body);

      const writeTask = ensureDir(dirname(absPath))
        .then(() => writeFile(absPath, payload))
        .catch((error: unknown) => {
          failed = true;
          writeError ??= error;
        })
        .finally(() => {
          inFlight.delete(writeTask);
        });

      inFlight.add(writeTask);
      written[index] = entry.rel;
    }
  }

  const workerCount = Math.min(
    Math.max(1, Math.min(availableParallelism(), MAX_RENDER_WORKERS)),
    resources.length,
  );
  const workerResults = await Promise.allSettled(Array.from({ length: workerCount }, worker));
  await Promise.allSettled(inFlight);

  for (const result of workerResults) {
    if (result.status === "rejected") throw result.reason;
  }
  if (writeError !== undefined) throw writeError;

  return written.filter((rel): rel is string => rel !== undefined);
}

/** Resolve symlinks on the deepest existing ancestor so non-existent export paths match real roots. */
function resolveRealPath(targetPath: string): string {
  const absPath = resolve(targetPath);
  const missingSegments: string[] = [];

  for (let current = absPath; ;) {
    try {
      const real = realpathSync.native(current);
      return missingSegments.length > 0 ? join(real, ...missingSegments.reverse()) : real;
    } catch {
      const parent = dirname(current);
      if (parent === current) return absPath;
      missingSegments.push(basename(current));
      current = parent;
    }
  }
}

function isSameOrInside(target: string, dir: string): boolean {
  const rel = relative(resolveRealPath(dir), resolveRealPath(target));
  return rel === "" || (rel !== ".." && !rel.startsWith(`..${sep}`) && !isAbsolute(rel));
}
