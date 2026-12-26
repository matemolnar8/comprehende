import { createHash } from "node:crypto";
import { blobCacheKey, readBlobs, type BlobSpec } from "../git/blob.ts";
import { mergeBase } from "../git/repo.ts";
import { isLockfilePath } from "../schema/lockfile.ts";
import { basename, type DiffFile } from "../schema/types.ts";

const MAX_JSON_DIFFS = 6;
const MAX_JSON_BLOB_BYTES = 262_144;
const MAX_JSON_VALUE_CHARS = 80;
const MAX_JSON_FACT_CHARS = 400;
const MAX_PATHS_SHOWN = 5;
const MAX_FACTS_CHARS = 4_000;

function canonicalizeJson(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(canonicalizeJson);
  if (value !== null && typeof value === "object") {
    const record = value as Record<string, unknown>;
    const out = Object.create(null) as Record<string, unknown>;
    for (const key of Object.keys(record).sort()) {
      const child = record[key];
      if (key === "required" && Array.isArray(child) && child.every((x) => typeof x === "string")) {
        out[key] = [...child].sort();
      } else {
        out[key] = canonicalizeJson(child);
      }
    }
    return out;
  }
  return value;
}

function formatJsonValue(value: unknown): string {
  if (value === undefined) return "undefined";
  const text = JSON.stringify(value);
  if (text.length <= MAX_JSON_VALUE_CHARS) return text;
  if (Array.isArray(value)) return `[...${value.length} items]`;
  if (value !== null && typeof value === "object") {
    return `{...${Object.keys(value as Record<string, unknown>).length} keys}`;
  }
  return `${text.slice(0, MAX_JSON_VALUE_CHARS - 3)}...`;
}

function diffCanonicalJson(a: unknown, b: unknown, path = "$", diffs: string[] = []): string[] {
  if (diffs.length > MAX_JSON_DIFFS) return diffs;
  if (a === b) return diffs;
  if (
    a === null ||
    b === null ||
    typeof a !== "object" ||
    typeof b !== "object" ||
    Array.isArray(a) !== Array.isArray(b)
  ) {
    diffs.push(`${path}: ${formatJsonValue(a)} -> ${formatJsonValue(b)}`);
    return diffs;
  }
  if (Array.isArray(a) && Array.isArray(b)) {
    const max = Math.max(a.length, b.length);
    for (let i = 0; i < max; i++) {
      diffCanonicalJson(a[i], b[i], `${path}[${i}]`, diffs);
      if (diffs.length > MAX_JSON_DIFFS) return diffs;
    }
    return diffs;
  }
  const ao = a as Record<string, unknown>;
  const bo = b as Record<string, unknown>;
  const keys = [...new Set([...Object.keys(ao), ...Object.keys(bo)])].sort();
  for (const key of keys) {
    const aVal = Object.hasOwn(ao, key) ? ao[key] : undefined;
    const bVal = Object.hasOwn(bo, key) ? bo[key] : undefined;
    diffCanonicalJson(aVal, bVal, `${path}.${key}`, diffs);
    if (diffs.length > MAX_JSON_DIFFS) return diffs;
  }
  return diffs;
}

function hasUnsafeNumberChange(file: DiffFile): boolean {
  for (const hunk of file.hunks) {
    for (const line of hunk.lines) {
      if (line.kind !== "ctx" && /\b\d{16,}\b|\b\d+(?:\.\d+)?[eE][+-]?\d+\b/.test(line.text)) {
        return true;
      }
    }
  }
  return false;
}

/**
 * Exact, language-agnostic Git facts computed once during `pregroup --digest`:
 * 1. Diff line totals including lockfiles when lockfiles are present.
 * 2. Byte-identical non-empty changed files at head (sharing a basename).
 * 3. Semantic JSON diff against merge-base ignoring object key and `required` array order.
 */
export async function readFacts(
  cwd: string,
  baseSha: string,
  headSha: string,
  files: readonly DiffFile[],
): Promise<string[]> {
  const byBase = new Map<string, string[]>();
  for (const file of files) {
    if (file.binary || file.status === "deleted" || isLockfilePath(file.path)) continue;
    const name = basename(file.path);
    const list = byBase.get(name);
    if (list) list.push(file.path);
    else byBase.set(name, [file.path]);
  }
  const sameBasePaths = [...byBase.values()].filter((group) => group.length >= 2).flat();

  const modifiedJsonFiles = files.filter(
    (file) =>
      file.path.endsWith(".json") &&
      (file.status === "modified" ||
        (file.status === "renamed" && file.hunks.some((hunk) => hunk.lines.length > 0))) &&
      !file.binary &&
      !file.generated &&
      !isLockfilePath(file.path),
  );

  // Three-dot diffs compare merge-base against head; only resolve merge-base when reading base JSON blobs.
  const jsonBaseSha =
    modifiedJsonFiles.length > 0 ? await mergeBase(cwd, baseSha, headSha) : baseSha;

  const blobSpecByKey = new Map<string, BlobSpec>();
  const addBlobSpec = (ref: string, path: string): void => {
    const key = blobCacheKey(ref, path);
    if (!blobSpecByKey.has(key)) blobSpecByKey.set(key, { ref, path });
  };
  for (const path of sameBasePaths) addBlobSpec(headSha, path);
  for (const file of modifiedJsonFiles) {
    addBlobSpec(jsonBaseSha, file.oldPath ?? file.path);
    addBlobSpec(headSha, file.path);
  }
  const blobSpecs = [...blobSpecByKey.values()];

  const blobs = blobSpecs.length > 0 ? await readBlobs(cwd, blobSpecs) : [];
  const blobByKey = new Map<string, Buffer | undefined>();
  blobSpecs.forEach((spec, index) => {
    blobByKey.set(blobCacheKey(spec.ref, spec.path), blobs[index]);
  });

  // 1. Diff totals including lockfiles when lockfiles are present.
  const totalFacts: string[] = [];
  const lockfiles = files.filter((file) => isLockfilePath(file.path));
  if (lockfiles.length > 0) {
    let nonLockAdded = 0;
    let nonLockRemoved = 0;
    for (const file of files) {
      if (isLockfilePath(file.path)) continue;
      for (const hunk of file.hunks) {
        for (const line of hunk.lines) {
          if (line.kind === "add") nonLockAdded++;
          else if (line.kind === "del") nonLockRemoved++;
        }
      }
    }
    const allLockfilesText = lockfiles.every(
      (file) => file.added !== undefined && file.removed !== undefined,
    );
    const lockSummary = lockfiles
      .map((file) =>
        file.added !== undefined && file.removed !== undefined
          ? `${file.path} (+${file.added}/-${file.removed})`
          : `${file.path} (binary)`,
      )
      .join(", ");
    const nonLockCount = files.length - lockfiles.length;
    if (allLockfilesText) {
      const lockAdded = lockfiles.reduce((sum, file) => sum + (file.added ?? 0), 0);
      const lockRemoved = lockfiles.reduce((sum, file) => sum + (file.removed ?? 0), 0);
      totalFacts.push(
        `totals (incl. lockfiles): ${nonLockCount} non-lockfile (+${nonLockAdded}/-${nonLockRemoved}) + ${lockSummary} = ${files.length} files (+${nonLockAdded + lockAdded}/-${nonLockRemoved + lockRemoved})`,
      );
    } else {
      totalFacts.push(
        `totals (incl. lockfiles): ${nonLockCount} non-lockfile (+${nonLockAdded}/-${nonLockRemoved}) + ${lockSummary} (${files.length} files total)`,
      );
    }
  }

  // 2. Byte-identical non-empty files at head.
  const identicalFacts: string[] = [];
  for (const paths of byBase.values()) {
    if (paths.length < 2) continue;
    const byHash = new Map<string, string[]>();
    for (const path of paths) {
      const buf = blobByKey.get(blobCacheKey(headSha, path));
      if (!buf || buf.length === 0) continue;
      const hash = createHash("sha256").update(buf).digest("hex");
      const list = byHash.get(hash);
      if (list) list.push(path);
      else byHash.set(hash, [path]);
    }
    for (const group of byHash.values()) {
      if (group.length >= 2) {
        const sorted = group.sort();
        const shown = sorted.slice(0, MAX_PATHS_SHOWN).join(" === ");
        const suffix =
          sorted.length > MAX_PATHS_SHOWN ? ` (+${sorted.length - MAX_PATHS_SHOWN} more)` : "";
        identicalFacts.push(`identical at head: ${shown}${suffix}`);
      }
    }
  }

  // 3. Semantic JSON diff (skipping huge blobs, unsafe/exponent numbers, and duplicate pairs).
  const jsonFacts: string[] = [];
  const reportedJsonHash = new Set<string>();
  for (const file of modifiedJsonFiles) {
    if (hasUnsafeNumberChange(file)) continue;
    const oldBuf = blobByKey.get(blobCacheKey(jsonBaseSha, file.oldPath ?? file.path));
    const newBuf = blobByKey.get(blobCacheKey(headSha, file.path));
    if (!oldBuf || !newBuf) continue;
    if (oldBuf.length > MAX_JSON_BLOB_BYTES || newBuf.length > MAX_JSON_BLOB_BYTES) continue;
    const pairHash = createHash("sha256").update(oldBuf).update("\0").update(newBuf).digest("hex");
    if (reportedJsonHash.has(pairHash)) continue;
    try {
      const oldJson = canonicalizeJson(JSON.parse(oldBuf.toString("utf8")));
      const newJson = canonicalizeJson(JSON.parse(newBuf.toString("utf8")));
      const diffs = diffCanonicalJson(oldJson, newJson);
      if (diffs.length === 0) {
        reportedJsonHash.add(pairHash);
        jsonFacts.push(
          `json semantic diff (${file.path}): identical ignoring key and required order`,
        );
      } else if (diffs.length <= MAX_JSON_DIFFS) {
        const line = `json semantic diff (${file.path}, ignoring key and required order): ${diffs.join("; ")}`;
        if (line.length <= MAX_JSON_FACT_CHARS) {
          reportedJsonHash.add(pairHash);
          jsonFacts.push(line);
        }
      }
    } catch {
      // Skip non-JSONC/invalid JSON files silently.
    }
  }

  const facts = [...totalFacts, ...identicalFacts, ...jsonFacts];

  // Bound total facts size so `# Facts` never crowds out `# Batch files` or blows tool caps.
  const bounded: string[] = [];
  let totalChars = 0;
  for (const fact of facts) {
    if (bounded.length > 0 && totalChars + fact.length + 3 > MAX_FACTS_CHARS) {
      bounded.push(`... (${facts.length - bounded.length} more facts omitted)`);
      break;
    }
    bounded.push(fact);
    totalChars += fact.length + 3;
  }

  return bounded;
}

export function formatFacts(facts: readonly string[]): string {
  if (facts.length === 0) return "";
  return ["# Facts", ...facts.map((fact) => `- ${fact}`)].join("\n");
}
