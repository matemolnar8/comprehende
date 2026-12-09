import { imageMediaType } from "../schema/image.ts";
import { GitError, MAX_BUFFER, gitBuffer, gitBufferWithInput } from "./exec.ts";
import { parseLfsPointer, readLfsObject } from "./lfs.ts";
import { assertSafePath, assertSafeRef } from "./repo.ts";

export type BlobSpec = {
  ref: string;
  path: string;
};

export type ImageBlob =
  | { ok: true; bytes: Buffer; mediaType: string; lfs: boolean }
  | { ok: false; oid: string };

const BATCH_CHECK_HEADER = /^(blob|tree|commit|tag) (\d+)$/;
const BATCH_HEADER = /^([0-9a-f]{40}|[0-9a-f]{64}) (blob|tree|commit|tag) (\d+)$/;
const SUBMODULE_HEADER = /^([0-9a-f]{40}|[0-9a-f]{64}) submodule$/;
const LINE_BREAK = /[\r\n]/;

export function blobCacheKey(ref: string, path: string): string {
  return `${ref}\0${path}`;
}

export async function readBlob(cwd: string, ref: string, path: string): Promise<Buffer> {
  assertSafeRef(ref);
  assertSafePath(path);
  return gitBuffer(cwd, ["cat-file", "blob", `${ref}:${path}`]);
}

/**
 * Reads many blobs in bounded `git cat-file --batch` chunks after a `--batch-check` pass.
 * Returns `undefined` for missing, ambiguous, non-blob, or oversize (`> maxBytes`) objects,
 * matching `readBlob`'s failure cases and 64 MiB buffer cap per entry.
 */
export async function readBlobs(
  cwd: string,
  specs: readonly BlobSpec[],
  maxBytes: number = MAX_BUFFER,
): Promise<(Buffer | undefined)[]> {
  for (const spec of specs) {
    assertSafeRef(spec.ref);
    assertSafePath(spec.path);
  }
  if (specs.length === 0) {
    return [];
  }

  const uniqueBatch: { key: string; query: string }[] = [];
  const uniqueFallback: { key: string; spec: BlobSpec }[] = [];
  const seen = new Set<string>();
  const keys: string[] = [];

  for (const spec of specs) {
    const key = blobCacheKey(spec.ref, spec.path);
    keys.push(key);
    if (seen.has(key)) {
      continue;
    }
    seen.add(key);
    if (LINE_BREAK.test(spec.ref) || LINE_BREAK.test(spec.path)) {
      uniqueFallback.push({ key, spec });
    } else {
      uniqueBatch.push({ key, query: `${spec.ref}:${spec.path}` });
    }
  }

  const byKey = new Map<string, Buffer | undefined>();

  if (uniqueBatch.length > 0) {
    const checkInput = Buffer.from(
      `${uniqueBatch.map((entry) => entry.query).join("\n")}\n`,
      "utf8",
    );
    const checkOut = await gitBufferWithInput(
      cwd,
      ["cat-file", "--batch-check=%(objecttype) %(objectsize)"],
      checkInput,
    );
    const sizes = parseCatFileBatchCheck(
      checkOut,
      uniqueBatch.map((entry) => entry.query),
      maxBytes,
    );

    const toRead: { key: string; query: string; size: number }[] = [];
    for (const [index, entry] of uniqueBatch.entries()) {
      const size = sizes[index];
      if (size === undefined) {
        byKey.set(entry.key, undefined);
      } else {
        toRead.push({ ...entry, size });
      }
    }

    const chunkLimit = Math.floor(maxBytes / 2);
    for (const chunk of partitionBlobChunks(toRead, chunkLimit)) {
      const batchInput = Buffer.from(`${chunk.map((entry) => entry.query).join("\n")}\n`, "utf8");
      const batchOut = await gitBufferWithInput(cwd, ["cat-file", "--batch"], batchInput);
      const parsed = parseCatFileBatch(
        batchOut,
        chunk.map((entry) => entry.query),
        maxBytes,
      );
      for (const [index, entry] of chunk.entries()) {
        byKey.set(entry.key, parsed[index]);
      }
    }
  }

  for (const { key, spec } of uniqueFallback) {
    try {
      const blob = await readBlob(cwd, spec.ref, spec.path);
      byKey.set(key, blob.length <= maxBytes ? blob : undefined);
    } catch (error) {
      if (error instanceof GitError) {
        byKey.set(key, undefined);
      } else {
        throw error;
      }
    }
  }

  return keys.map((key) => byKey.get(key));
}

export function parseCatFileBatchCheck(
  stdout: Buffer,
  queries: readonly string[],
  maxBytes: number = MAX_BUFFER,
): (number | undefined)[] {
  const sizes: (number | undefined)[] = [];
  let offset = 0;

  for (const query of queries) {
    const lineEnd = stdout.indexOf(0x0a, offset);
    if (lineEnd === -1) {
      throw new GitError(
        `unexpected end of git cat-file --batch-check output while reading ${query}`,
        ["cat-file", "--batch-check"],
        "",
        null,
      );
    }
    const header = stdout.subarray(offset, lineEnd).toString("utf8");
    offset = lineEnd + 1;

    if (
      header === `${query} missing` ||
      header === `${query} ambiguous` ||
      SUBMODULE_HEADER.test(header)
    ) {
      sizes.push(undefined);
      continue;
    }

    const match = BATCH_CHECK_HEADER.exec(header);
    if (match === null || match[1] === undefined || match[2] === undefined) {
      throw new GitError(
        `unexpected git cat-file --batch-check header for ${query}: ${header}`,
        ["cat-file", "--batch-check"],
        "",
        null,
      );
    }

    const type = match[1];
    const size = Number(match[2]);
    sizes.push(
      type === "blob" && Number.isSafeInteger(size) && size <= maxBytes ? size : undefined,
    );
  }

  if (offset !== stdout.length) {
    throw new GitError(
      `unexpected trailing bytes in git cat-file --batch-check output (${stdout.length - offset} bytes)`,
      ["cat-file", "--batch-check"],
      "",
      null,
    );
  }

  return sizes;
}

export function partitionBlobChunks<T extends { size: number }>(
  entries: readonly T[],
  chunkLimit: number = Math.floor(MAX_BUFFER / 2),
): T[][] {
  const chunks: T[][] = [];
  let current: T[] = [];
  let currentBytes = 0;

  for (const entry of entries) {
    if (current.length > 0 && currentBytes + entry.size > chunkLimit) {
      chunks.push(current);
      current = [];
      currentBytes = 0;
    }
    current.push(entry);
    currentBytes += entry.size;
  }

  if (current.length > 0) {
    chunks.push(current);
  }
  return chunks;
}

function parseCatFileBatch(
  stdout: Buffer,
  queries: readonly string[],
  maxBytes: number = MAX_BUFFER,
): (Buffer | undefined)[] {
  const results: (Buffer | undefined)[] = [];
  let offset = 0;

  for (const query of queries) {
    const lineEnd = stdout.indexOf(0x0a, offset);
    if (lineEnd === -1) {
      throw new GitError(
        `unexpected end of git cat-file --batch output while reading ${query}`,
        ["cat-file", "--batch"],
        "",
        null,
      );
    }
    const header = stdout.subarray(offset, lineEnd).toString("utf8");
    offset = lineEnd + 1;

    if (
      header === `${query} missing` ||
      header === `${query} ambiguous` ||
      SUBMODULE_HEADER.test(header)
    ) {
      results.push(undefined);
      continue;
    }

    const match = BATCH_HEADER.exec(header);
    if (match === null || match[2] === undefined || match[3] === undefined) {
      throw new GitError(
        `unexpected git cat-file --batch header for ${query}: ${header}`,
        ["cat-file", "--batch"],
        "",
        null,
      );
    }

    const type = match[2];
    const size = Number(match[3]);
    if (offset + size + 1 > stdout.length || stdout[offset + size] !== 0x0a) {
      throw new GitError(
        `truncated git cat-file --batch payload for ${query}`,
        ["cat-file", "--batch"],
        "",
        null,
      );
    }

    results.push(
      type === "blob" && size <= maxBytes ? stdout.subarray(offset, offset + size) : undefined,
    );
    offset += size + 1;
  }

  if (offset !== stdout.length) {
    throw new GitError(
      `unexpected trailing bytes in git cat-file --batch output (${stdout.length - offset} bytes)`,
      ["cat-file", "--batch"],
      "",
      null,
    );
  }

  return results;
}

export async function resolveImageBlob(
  cwd: string,
  path: string,
  blob: Buffer,
  commonDir?: string | (() => Promise<string>),
): Promise<ImageBlob> {
  const pointer = parseLfsPointer(blob);
  if (pointer === undefined) {
    return { ok: true, bytes: blob, mediaType: imageMediaType(path), lfs: false };
  }
  const object = await readLfsObject(cwd, pointer, commonDir);
  if (object === undefined) {
    return { ok: false, oid: pointer.oid };
  }
  return { ok: true, bytes: object, mediaType: imageMediaType(path), lfs: true };
}

export async function readImageBlob(cwd: string, ref: string, path: string): Promise<ImageBlob> {
  const blob = await readBlob(cwd, ref, path);
  return resolveImageBlob(cwd, path, blob);
}
