import { cp, mkdir, rm, writeFile } from "node:fs/promises";
import { existsSync, realpathSync } from "node:fs";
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

const MAX_EXPORT_CONCURRENCY = 8;
const MAX_PENDING_WRITES = 32;

export type ExportOptions = {
  cwd: string;
  dataPath: string;
  outDir: string;
  uiRoot?: string;
};

export type ExportResult = {
  outDir: string;
  apiFiles: string[];
  ctx: ReviewContext;
};

export async function exportStaticSite(opts: ExportOptions): Promise<ExportResult> {
  const outDir = resolve(opts.outDir);
  const uiRoot = resolve(opts.uiRoot ?? join(findPackageRoot(), "dist/ui"));
  if (!existsSync(uiRoot)) {
    throw new Error(
      "UI is missing from this install. Reinstall comprehende from npm, or from a git checkout run `pnpm build`.",
    );
  }
  if (existsSync(join(outDir, ".git"))) {
    throw new Error(`refusing to write export into a git repository: ${outDir}`);
  }

  const opened = await openReview(opts.cwd, opts.dataPath);
  if (opened.repo.root !== null && isSameOrInside(outDir, opened.repo.root)) {
    throw new Error(`refusing to write export inside the git work tree: ${outDir}`);
  }
  const ctx = { ...opened, repo: { ...opened.repo, root: null } };
  const baseResources = listResources(ctx);
  const blobs = new Map<string, Buffer | undefined>();
  const cache: RenderCache = { blobs };

  const initialSpecs = collectBlobSpecs(ctx, baseResources, blobs);
  await Promise.all([prepareOutDir(outDir), loadBlobsIntoCache(ctx.cwd, initialSpecs, blobs)]);

  const assets = await markdownAssets(ctx, cache);
  const resources = deduplicateResources([...baseResources, ...assets.images]);
  const extraImageSpecs = collectBlobSpecs(ctx, assets.images, blobs);

  const [, excludedChunks] = await Promise.all([
    loadBlobsIntoCache(ctx.cwd, extraImageSpecs, blobs),
    unusedHighlighterChunkPaths(uiRoot, highlightPathsFromFiles(ctx.files), assets.fences),
  ]);

  const copyUi = cp(uiRoot, outDir, {
    recursive: true,
    filter: (src) => !excludedChunks.has(resolve(src)),
  });
  const writeAll = writeResources(ctx, outDir, resources, cache);
  const [copyResult, writeResult] = await Promise.allSettled([copyUi, writeAll]);
  if (copyResult.status === "rejected") {
    throw copyResult.reason;
  }
  if (writeResult.status === "rejected") {
    throw writeResult.reason;
  }

  return { outDir, apiFiles: writeResult.value, ctx };
}

async function prepareOutDir(outDir: string): Promise<void> {
  await mkdir(outDir, { recursive: true });
  await Promise.all([
    rm(join(outDir, "assets"), { recursive: true, force: true }),
    rm(join(outDir, "api"), { recursive: true, force: true }),
  ]);
}

function collectBlobSpecs(
  ctx: ReviewContext,
  resources: readonly ApiResource[],
  loaded: ReadonlyMap<string, Buffer | undefined>,
): BlobSpec[] {
  const specs: BlobSpec[] = [];
  const queued = new Set<string>();
  for (const resource of resources) {
    const spec = resourceBlobSpec(ctx, resource);
    if (spec === undefined) {
      continue;
    }
    const key = blobCacheKey(spec.ref, spec.path);
    if (loaded.has(key) || queued.has(key)) {
      continue;
    }
    queued.add(key);
    specs.push(spec);
  }
  return specs;
}

async function loadBlobsIntoCache(
  cwd: string,
  specs: readonly BlobSpec[],
  cache: Map<string, Buffer | undefined>,
): Promise<void> {
  if (specs.length === 0) {
    return;
  }
  const results = await readBlobs(cwd, specs);
  for (const [index, spec] of specs.entries()) {
    cache.set(blobCacheKey(spec.ref, spec.path), results[index]);
  }
}

function deduplicateResources(
  resources: readonly ApiResource[],
): { resource: ApiResource; rel: string }[] {
  const seen = new Set<string>();
  const unique: { resource: ApiResource; rel: string }[] = [];
  for (const resource of resources) {
    // A Markdown file can show an image that is also a changed file.
    const rel = apiFsRel(resource);
    if (seen.has(rel)) {
      continue;
    }
    seen.add(rel);
    unique.push({ resource, rel });
  }
  return unique;
}

async function writeResources(
  ctx: ReviewContext,
  outDir: string,
  resources: readonly { resource: ApiResource; rel: string }[],
  cache: RenderCache,
): Promise<string[]> {
  if (resources.length === 0) {
    return [];
  }
  const concurrency = Math.max(1, Math.min(availableParallelism(), MAX_EXPORT_CONCURRENCY));
  const written = Array.from<string | undefined>({ length: resources.length });
  const dirReady = new Map<string, Promise<void>>();
  const ensureDir = (dir: string): Promise<void> => {
    let pending = dirReady.get(dir);
    if (pending === undefined) {
      pending = mkdir(dir, { recursive: true }).then(() => undefined);
      dirReady.set(dir, pending);
    }
    return pending;
  };

  const inFlightWrites = new Set<Promise<void>>();
  let failed = false;
  let writeError: unknown;
  const scheduleWrite = async (abs: string, body: Snapshot): Promise<void> => {
    while (inFlightWrites.size >= MAX_PENDING_WRITES) {
      await Promise.race(inFlightWrites);
      if (failed) {
        return;
      }
    }
    if (failed) {
      return;
    }
    const task = (async () => {
      await ensureDir(dirname(abs));
      if (body.encoding === "json") {
        await writeFile(abs, snapshotJson(body.body));
      } else {
        await writeFile(abs, Buffer.from(body.body));
      }
    })();
    const tracked = task
      .catch((error: unknown) => {
        failed = true;
        writeError ??= error;
      })
      .finally(() => {
        inFlightWrites.delete(tracked);
      });
    inFlightWrites.add(tracked);
  };

  let nextIndex = 0;
  const worker = async (): Promise<void> => {
    while (!failed) {
      const index = nextIndex;
      if (index >= resources.length) {
        return;
      }
      nextIndex += 1;
      const entry = resources[index];
      if (entry === undefined) {
        return;
      }
      let body: Snapshot;
      try {
        body = await renderResource(ctx, entry.resource, cache);
      } catch (error) {
        if (isUnavailableSnapshot(error)) {
          continue;
        }
        failed = true;
        throw error;
      }
      if (failed) {
        return;
      }
      const abs = join(outDir, ...entry.rel.split("/"));
      await scheduleWrite(abs, body);
      written[index] = entry.rel;
    }
  };

  const workerCount = Math.min(concurrency, resources.length);
  const workerResults = await Promise.allSettled(
    Array.from({ length: workerCount }, () => worker()),
  );
  await Promise.allSettled(inFlightWrites);
  for (const result of workerResults) {
    if (result.status === "rejected") {
      throw result.reason;
    }
  }
  if (writeError !== undefined) {
    throw writeError;
  }
  return written.filter((rel): rel is string => rel !== undefined);
}

function isSameOrInside(target: string, dir: string): boolean {
  const rel = relative(resolveRealPath(dir), resolveRealPath(target));
  return rel === "" || (rel !== ".." && !rel.startsWith(`..${sep}`) && !isAbsolute(rel));
}

/** Resolve symlinks on the deepest existing ancestor so non-existent export paths match real roots. */
function resolveRealPath(target: string): string {
  const abs = resolve(target);
  const tail: string[] = [];
  let cursor = abs;
  while (true) {
    try {
      const real = realpathSync.native(cursor);
      return tail.length === 0 ? real : join(real, ...tail.reverse());
    } catch {
      const parent = dirname(cursor);
      if (parent === cursor) {
        return abs;
      }
      tail.push(basename(cursor));
      cursor = parent;
    }
  }
}
