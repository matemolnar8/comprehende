import { existsSync } from "node:fs";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { imageMediaType, LFS_POINTER_VERSION } from "../schema/image.ts";
import { git, gitBuffer, gitBufferWithInput, GitError, gitOk, MAX_BUFFER } from "./exec.ts";
import { assertSafePath, assertSafeRef, gitCommonDir } from "./repo.ts";

export type BlobSpec = { ref: string; path: string };
export type LfsPointer = { oid: string; size: number };
export type ImageBlob =
  | { ok: true; bytes: Buffer; mediaType: string; lfs: boolean }
  | { ok: false; oid: string };

const BATCH_CHECK_RE = /^(blob|tree|commit|tag) (\d+)$/;
const BATCH_RE = /^(?:[0-9a-f]{40}|[0-9a-f]{64}) (blob|tree|commit|tag) (\d+)$/;
const SUBMODULE_RE = /^(?:[0-9a-f]{40}|[0-9a-f]{64}) submodule$/;
/** Generators put their marker at the top; a license header can push it down a few lines. */
const HEADER_LINES = 20;
/** Loose so git narrows cheaply in POSIX regex; `hasGeneratedMarker` decides. */
const GIT_PATTERN = "generated|do not (edit|modify)";
const GENERATED_MARKER =
  /@generated|do not (edit|modify)|auto[- ]?generated|automatically generated|file (is|was) generated|^\W*(code )?generated (by|file)\b/i;

export const blobCacheKey = (ref: string, path: string) => `${ref}\0${path}`;
/** A line that states the file is generated, as codegen tools write it. A mention in prose is not one. */
export const hasGeneratedMarker = (line: string) => GENERATED_MARKER.test(line);

export async function readBlob(cwd: string, ref: string, path: string): Promise<Buffer> {
  assertSafeRef(ref);
  assertSafePath(path);
  return gitBuffer(cwd, ["cat-file", "blob", `${ref}:${path}`]);
}

export async function showFile(cwd: string, ref: string, path: string): Promise<string> {
  const bytes = await readBlob(cwd, ref, path);
  return bytes.toString("utf8");
}

export async function fileExistsAt(cwd: string, ref: string, path: string): Promise<boolean> {
  assertSafeRef(ref);
  assertSafePath(path);
  return gitOk(cwd, ["cat-file", "-e", `${ref}:${path}`]);
}

export function parseLfsPointer(bytes: Uint8Array): LfsPointer | undefined {
  if (bytes.length === 0 || bytes.length > 1024 || bytes.includes(0)) return undefined;
  const text = new TextDecoder("utf8").decode(bytes);
  if (!text.startsWith(`${LFS_POINTER_VERSION}\n`)) return undefined;
  const oid = /^oid sha256:([a-f0-9]{64})$/m.exec(text)?.[1];
  const size = /^size (\d+)$/m.exec(text)?.[1];
  if (!oid || !size) return undefined;
  return { oid, size: Number(size) };
}

export const lfsObjectPath = (commonDir: string, oid: string) =>
  join(commonDir, "lfs", "objects", oid.slice(0, 2), oid.slice(2, 4), oid);

export async function readLfsObject(
  cwd: string,
  pointer: LfsPointer,
  commonDir?: string | (() => Promise<string>),
): Promise<Buffer | undefined> {
  const common =
    typeof commonDir === "function" ? await commonDir() : (commonDir ?? (await gitCommonDir(cwd)));
  const stored = lfsObjectPath(common, pointer.oid);
  return existsSync(stored) ? readFile(stored) : undefined;
}

export async function resolveImageBlob(
  cwd: string,
  path: string,
  blob: Buffer,
  commonDir?: string | (() => Promise<string>),
): Promise<ImageBlob> {
  const pointer = parseLfsPointer(blob);
  if (!pointer) return { ok: true, bytes: blob, mediaType: imageMediaType(path), lfs: false };

  const object = await readLfsObject(cwd, pointer, commonDir);
  if (!object) return { ok: false, oid: pointer.oid };
  return { ok: true, bytes: object, mediaType: imageMediaType(path), lfs: true };
}

export async function readImageBlob(cwd: string, ref: string, path: string): Promise<ImageBlob> {
  return resolveImageBlob(cwd, path, await readBlob(cwd, ref, path));
}

/**
 * Reads many blobs in bounded `git cat-file --batch` chunks after a `--batch-check` pass.
 * Returns `undefined` for missing, ambiguous, non-blob, or oversize (`> maxBytes`) objects,
 * matching `readBlob`'s failure cases and 64 MiB buffer cap per entry.
 */
export async function readBlobs(
  cwd: string,
  specs: readonly BlobSpec[],
  maxBytes = MAX_BUFFER,
): Promise<(Buffer | undefined)[]> {
  for (const spec of specs) {
    assertSafeRef(spec.ref);
    assertSafePath(spec.path);
  }
  if (specs.length === 0) return [];

  const batch: { key: string; query: string }[] = [];
  const fallback: { key: string; spec: BlobSpec }[] = [];
  const seen = new Set<string>();
  const keys = specs.map((spec) => {
    const key = blobCacheKey(spec.ref, spec.path);
    if (!seen.has(key)) {
      seen.add(key);
      if (/[\r\n]/.test(spec.ref) || /[\r\n]/.test(spec.path)) {
        fallback.push({ key, spec });
      } else {
        batch.push({ key, query: `${spec.ref}:${spec.path}` });
      }
    }
    return key;
  });

  const byKey = new Map<string, Buffer | undefined>();

  if (batch.length > 0) {
    const queries = batch.map((entry) => entry.query);
    const checkOutput = await gitBufferWithInput(
      cwd,
      ["cat-file", "--batch-check=%(objecttype) %(objectsize)"],
      Buffer.from(`${queries.join("\n")}\n`, "utf8"),
    );
    const sizes = parseCatFileBatchCheck(checkOutput, queries, maxBytes);

    const toRead: { key: string; query: string; size: number }[] = [];
    for (let i = 0; i < batch.length; i++) {
      const entry = batch[i];
      const size = sizes[i];
      if (!entry) continue;
      if (size === undefined) {
        byKey.set(entry.key, undefined);
      } else {
        toRead.push({ ...entry, size });
      }
    }

    for (const chunk of partitionBlobChunks(toRead, Math.floor(maxBytes / 2))) {
      const chunkQueries = chunk.map((entry) => entry.query);
      const batchOutput = await gitBufferWithInput(
        cwd,
        ["cat-file", "--batch"],
        Buffer.from(`${chunkQueries.join("\n")}\n`, "utf8"),
      );
      const parsed = parseCatFile(batchOutput, chunkQueries, true, maxBytes);
      chunk.forEach((entry, index) => byKey.set(entry.key, parsed[index]));
    }
  }

  for (const { key, spec } of fallback) {
    try {
      const blob = await readBlob(cwd, spec.ref, spec.path);
      byKey.set(key, blob.length <= maxBytes ? blob : undefined);
    } catch (error) {
      if (error instanceof GitError) byKey.set(key, undefined);
      else throw error;
    }
  }

  return keys.map((key) => byKey.get(key));
}

export const parseCatFileBatchCheck = (
  stdout: Buffer,
  queries: readonly string[],
  maxBytes = MAX_BUFFER,
) => parseCatFile(stdout, queries, false, maxBytes);

function parseCatFile(
  stdout: Buffer,
  queries: readonly string[],
  withBody: true,
  maxBytes: number,
): (Buffer | undefined)[];
function parseCatFile(
  stdout: Buffer,
  queries: readonly string[],
  withBody: false,
  maxBytes: number,
): (number | undefined)[];
function parseCatFile(
  stdout: Buffer,
  queries: readonly string[],
  withBody: boolean,
  maxBytes: number,
): (Buffer | number | undefined)[] {
  const flag = withBody ? "--batch" : "--batch-check";
  const headerPattern = withBody ? BATCH_RE : BATCH_CHECK_RE;
  function fail(message: string): never {
    throw new GitError(message, ["cat-file", flag], "", null);
  }

  const results: (Buffer | number | undefined)[] = [];
  let offset = 0;

  for (const query of queries) {
    const newlineIndex = stdout.indexOf(0x0a, offset);
    if (newlineIndex === -1) {
      fail(`unexpected end of git cat-file ${flag} output while reading ${query}`);
    }
    const header = stdout.subarray(offset, newlineIndex).toString("utf8");
    offset = newlineIndex + 1;

    if (
      header === `${query} missing` ||
      header === `${query} ambiguous` ||
      SUBMODULE_RE.test(header)
    ) {
      results.push(undefined);
      continue;
    }

    const match = headerPattern.exec(header);
    if (!match || !match[1] || !match[2]) {
      fail(`unexpected git cat-file ${flag} header for ${query}: ${header}`);
    }

    const size = Number(match[2]);
    const valid = match[1] === "blob" && Number.isSafeInteger(size) && size <= maxBytes;
    if (!withBody) {
      results.push(valid ? size : undefined);
      continue;
    }

    if (offset + size + 1 > stdout.length || stdout[offset + size] !== 0x0a) {
      fail(`truncated git cat-file --batch payload for ${query}`);
    }
    results.push(valid ? stdout.subarray(offset, offset + size) : undefined);
    offset += size + 1;
  }

  if (offset !== stdout.length) {
    fail(
      `unexpected trailing bytes in git cat-file ${flag} output (${stdout.length - offset} bytes)`,
    );
  }

  return results;
}

export function partitionBlobChunks<T extends { size: number }>(
  entries: readonly T[],
  chunkLimit = Math.floor(MAX_BUFFER / 2),
): T[][] {
  const chunks: T[][] = [];
  let current: T[] = [];
  let bytes = 0;

  for (const entry of entries) {
    if (current.length > 0 && bytes + entry.size > chunkLimit) {
      chunks.push(current);
      current = [];
      bytes = 0;
    }
    current.push(entry);
    bytes += entry.size;
  }
  if (current.length > 0) chunks.push(current);

  return chunks;
}

/** Paths whose blob at `ref` carries a generated marker in its first lines or `linguist-generated` in `.gitattributes`. */
export async function generatedPaths(
  cwd: string,
  ref: string,
  paths: readonly string[],
): Promise<Set<string>> {
  assertSafeRef(ref);
  for (const path of paths) assertSafePath(path);
  if (paths.length === 0) return new Set();

  const [grepOutput, attrOutput] = await Promise.all([
    git(
      cwd,
      [
        "--literal-pathspecs",
        "grep",
        "-z",
        "-n",
        "-i",
        "-I",
        "-E",
        "-e",
        GIT_PATTERN,
        ref,
        "--",
        ...paths,
      ],
      { allowFail: true },
    ),
    // Read `linguist-generated` attributes at `ref` in one batched `git check-attr` call.
    // Git <2.40 lacks `--source`; fall back cleanly to no attribute matches.
    gitBufferWithInput(
      cwd,
      ["check-attr", `--source=${ref}`, "--stdin", "-z", "linguist-generated"],
      Buffer.from(`${paths.join("\0")}\0`, "utf8"),
    ).catch((error: unknown) => {
      if (
        error instanceof GitError &&
        /(?:unknown|unrecognized) option.*source/i.test(error.stderr)
      ) {
        return Buffer.alloc(0);
      }
      throw error;
    }),
  ]);

  const generated = new Set<string>();
  for (const record of grepOutput.split("\n")) {
    const [refPath, line, text] = record.split("\0");
    if (refPath && line && text && Number(line) <= HEADER_LINES && hasGeneratedMarker(text)) {
      generated.add(refPath.slice(ref.length + 1));
    }
  }

  const fields = attrOutput.toString("utf8").split("\0");
  for (let i = 0; i + 2 < fields.length; i += 3) {
    const path = fields[i];
    const attribute = fields[i + 1];
    const value = fields[i + 2]?.toLowerCase();
    if (!path || attribute !== "linguist-generated") continue;
    if (value === "set" || value === "true") generated.add(path);
    else if (value === "unset" || value === "false") generated.delete(path);
  }

  return generated;
}
