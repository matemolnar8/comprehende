import { imageMediaType } from "../schema/image.ts";
import { GitError, gitBuffer, gitBufferWithInput } from "./exec.ts";
import { parseLfsPointer, readLfsObject } from "./lfs.ts";
import { assertSafePath, assertSafeRef } from "./repo.ts";

export type BlobSpec = {
  ref: string;
  path: string;
};

export type ImageBlob =
  | { ok: true; bytes: Buffer; mediaType: string; lfs: boolean }
  | { ok: false; oid: string };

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
 * Reads many blobs in one `git cat-file --batch` call. Returns `undefined` for missing,
 * ambiguous, or non-blob objects, matching `readBlob`'s failure cases per entry.
 */
export async function readBlobs(
  cwd: string,
  specs: readonly BlobSpec[],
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
    const input = Buffer.from(`${uniqueBatch.map((entry) => entry.query).join("\n")}\n`, "utf8");
    const stdout = await gitBufferWithInput(cwd, ["cat-file", "--batch"], input);
    const parsed = parseCatFileBatch(
      stdout,
      uniqueBatch.map((entry) => entry.query),
    );
    for (const [index, entry] of uniqueBatch.entries()) {
      byKey.set(entry.key, parsed[index]);
    }
  }

  for (const { key, spec } of uniqueFallback) {
    try {
      byKey.set(key, await readBlob(cwd, spec.ref, spec.path));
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

function parseCatFileBatch(stdout: Buffer, queries: readonly string[]): (Buffer | undefined)[] {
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

    results.push(type === "blob" ? Buffer.from(stdout.subarray(offset, offset + size)) : undefined);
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
