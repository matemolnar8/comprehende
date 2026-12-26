import { createHash } from "node:crypto";
import { blobCacheKey, readBlobs, type BlobSpec } from "../git/blob.ts";
import { git, GitError } from "../git/exec.ts";
import { mergeBase } from "../git/repo.ts";
import { isLockfilePath } from "../schema/lockfile.ts";
import { basename, type DiffFile } from "../schema/types.ts";
import type { ChangeDigest } from "./digest.ts";

const MAX_JSON_DIFFS = 6;
const MAX_JSON_BLOB_BYTES = 262_144;
const MAX_BODY_BLOB_BYTES = 524_288;
const MAX_JSON_VALUE_CHARS = 80;
const MAX_JSON_FACT_CHARS = 400;
const MAX_GREP_SYMBOLS = 24;
const MAX_PATHS_SHOWN = 5;
const MAX_SYMBOL_LIST_CHARS = 600;
const MAX_FACTS_CHARS = 4_000;

const IGNORED_KEYWORDS = new Set([
  "as",
  "async",
  "class",
  "const",
  "declare",
  "default",
  "def",
  "enum",
  "export",
  "extends",
  "false",
  "fn",
  "from",
  "func",
  "function",
  "implements",
  "interface",
  "let",
  "new",
  "null",
  "pub",
  "return",
  "struct",
  "trait",
  "true",
  "type",
  "var",
]);

const GENERAL_EXPORT_PATTERNS: readonly RegExp[] = [
  /^\s*export\s+(?:default\s+)?(?:declare\s+)?(?:abstract\s+)?(?:async\s+)?(?:const\s+enum|function\s*\*?|const|let|class|type|interface|enum)\s+([A-Za-z_$][A-Za-z0-9_$]*)/,
  /^\s*pub(?:\([^)]*\))?\s+(?:async\s+)?(?:fn|struct|enum|trait|type|const)\s+([A-Za-z_][A-Za-z0-9_]*)/,
  /^\s*func\s+(?:\([^)]*\)\s+)?([A-Z][A-Za-z0-9_]*)\s*\(/,
];

const PYTHON_EXPORT_PATTERN = /^(?:async\s+)?(?:def|class)\s+([A-Za-z][A-Za-z0-9_]*)\b/;

function isPythonPath(filePath: string): boolean {
  return /\.(?:py|pyi)$/i.test(filePath);
}

type SymbolTarget = {
  symbol: string;
  file: string;
  kind: "removed" | "moved" | "modified";
};

const SIGNATURE_OPEN_RE = /^(?:[)>]|}\s*[:)])[^;]*(?:\{\s*$|:\s*$)/;

function formatPathList(paths: readonly string[]): string {
  const shown = paths.slice(0, MAX_PATHS_SHOWN).join(", ");
  return paths.length > MAX_PATHS_SHOWN
    ? `${shown} (+${paths.length - MAX_PATHS_SHOWN} more)`
    : shown;
}

function formatSymbolList(symbols: readonly string[]): string {
  const shown: string[] = [];
  let chars = 0;
  for (const symbol of symbols) {
    const added = (shown.length === 0 ? 0 : 2) + symbol.length;
    if (shown.length > 0 && chars + added > MAX_SYMBOL_LIST_CHARS) {
      return `${shown.join(", ")} (+${symbols.length - shown.length} more)`;
    }
    shown.push(symbol);
    chars += added;
  }
  return shown.join(", ");
}

/**
 * Single O(N) forward pass mapping each 0-based line index to its enclosing top-level exported
 * symbol. Only indented non-blank lines inherit an enclosing export; any other column-0 non-blank
 * line starts a new export (unless completed on one line) or ends the previous one (except
 * multi-line signature openers like `): void {`, `}: Props) {`, or `) -> int:`).
 */
function indexEnclosingExports(lines: readonly string[], filePath: string): (string | undefined)[] {
  const result = Array.from<string | undefined>({ length: lines.length });
  let current: string | undefined;
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i] ?? "";
    if (line.trim().length === 0) continue;
    if (/^\s/.test(line)) {
      result[i] = current;
      continue;
    }
    if (SIGNATURE_OPEN_RE.test(line)) continue;
    const sym = matchExportedSymbol(line, filePath);
    current = sym && !/[;}]\s*(?:\/\/.*)?$/.test(line) ? sym : undefined;
  }
  return result;
}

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

function hasUnsafeIntegerChange(file: DiffFile): boolean {
  for (const hunk of file.hunks) {
    for (const line of hunk.lines) {
      if (line.kind !== "ctx" && /\b\d{16,}\b|\b\d+(?:\.\d+)?[eE][+-]?\d+\b/.test(line.text)) {
        return true;
      }
    }
  }
  return false;
}

function matchExportedSymbol(line: string, filePath: string): string | undefined {
  if (isPythonPath(filePath)) {
    const match = PYTHON_EXPORT_PATTERN.exec(line);
    const sym = match?.[1];
    return sym && sym.length >= 3 && !IGNORED_KEYWORDS.has(sym) ? sym : undefined;
  }
  for (const pattern of GENERAL_EXPORT_PATTERNS) {
    const match = pattern.exec(line);
    const sym = match?.[1];
    if (sym && sym.length >= 3 && !IGNORED_KEYWORDS.has(sym)) return sym;
  }
  return undefined;
}

function isExportedInSource(sourceText: string, symbol: string, filePath: string): boolean {
  const escaped = symbol.replaceAll(/[.*+?^${}()|[\]\\]/g, "\\$&");
  for (const line of sourceText.split("\n")) {
    if (matchExportedSymbol(line, filePath) === symbol) return true;
  }
  if (isPythonPath(filePath)) return false;
  const reExport = new RegExp(
    `\\bexport\\s+(?:type\\s+)?\\{[^}]*\\b${escaped}\\b[^}]*\\}|\\bexport\\s+default\\s+${escaped}\\b`,
  );
  return reExport.test(sourceText);
}

type ExportScan = {
  addedDeclFiles: Map<string, Set<string>>;
  fileAddedDecls: Map<string, Set<string>>;
  fileDeletedDecls: Map<string, Set<string>>;
  removedDecls: { symbol: string; file: string }[];
  modifiedDecls: { symbol: string; file: string }[];
  bodyScanFiles: {
    file: DiffFile;
    addLines: number[];
    delLines: number[];
  }[];
};

function scanExportDecls(files: readonly DiffFile[], digest: ChangeDigest): ExportScan {
  const kindByPath = new Map(digest.files.map((entry) => [entry.path, entry.kind]));
  const addedDeclFiles = new Map<string, Set<string>>();
  const fileAddedDecls = new Map<string, Set<string>>();
  const fileDeletedDecls = new Map<string, Set<string>>();
  const removedDecls: { symbol: string; file: string }[] = [];
  const modifiedDecls: { symbol: string; file: string }[] = [];
  const bodyScanFiles: ExportScan["bodyScanFiles"] = [];

  for (const file of files) {
    const kind = kindByPath.get(file.path);
    if (
      file.binary ||
      file.generated ||
      isLockfilePath(file.path) ||
      (kind !== "logic" && kind !== "move")
    ) {
      continue;
    }

    const trackEnclosing = file.status === "modified" || file.status === "renamed";
    const fileAdded = new Set<string>();
    const fileDeleted = new Set<string>();
    const addLines: number[] = [];
    const delLines: number[] = [];

    for (const hunk of file.hunks) {
      const hunkAdded = new Set<string>();
      const hunkDeleted = new Set<string>();

      for (const line of hunk.lines) {
        if (line.kind === "ctx") continue;
        const sym = matchExportedSymbol(line.text, file.path);
        if (sym) {
          if (line.kind === "add") {
            let set = addedDeclFiles.get(sym);
            if (!set) {
              set = new Set();
              addedDeclFiles.set(sym, set);
            }
            set.add(file.path);
            fileAdded.add(sym);
            hunkAdded.add(sym);
          } else {
            fileDeleted.add(sym);
            hunkDeleted.add(sym);
          }
        } else if (trackEnclosing && line.text.trim().length > 0 && /^\s/.test(line.text)) {
          if (line.kind === "add" && line.newNumber !== null) addLines.push(line.newNumber);
          else if (line.kind === "del" && line.oldNumber !== null) delLines.push(line.oldNumber);
        }
      }

      for (const sym of hunkDeleted) {
        if (hunkAdded.has(sym)) {
          modifiedDecls.push({ symbol: sym, file: file.path });
        } else {
          removedDecls.push({ symbol: sym, file: file.path });
        }
      }
    }

    if (fileAdded.size > 0) fileAddedDecls.set(file.path, fileAdded);
    if (fileDeleted.size > 0) fileDeletedDecls.set(file.path, fileDeleted);
    if (addLines.length > 0 || delLines.length > 0) {
      bodyScanFiles.push({ file, addLines, delLines });
    }
  }

  return {
    addedDeclFiles,
    fileAddedDecls,
    fileDeletedDecls,
    removedDecls,
    modifiedDecls,
    bodyScanFiles,
  };
}

function buildExportTargets(
  scan: ExportScan,
  digest: ChangeDigest,
  blobByKey: ReadonlyMap<string, Buffer | undefined>,
  diffBaseSha: string,
  headSha: string,
): { targets: SymbolTarget[]; overflow: string[] } {
  const modifiedDecls = [...scan.modifiedDecls];
  const movedToByPath = new Map(
    digest.files.map((entry) => [entry.path, new Set((entry.movedTo ?? []).map((p) => p.path))]),
  );

  for (const { file, addLines, delLines } of scan.bodyScanFiles) {
    const fileAdded = scan.fileAddedDecls.get(file.path);
    const fileDeleted = scan.fileDeletedDecls.get(file.path);
    const found = new Set<string>();

    if (addLines.length > 0) {
      const headBuf = blobByKey.get(blobCacheKey(headSha, file.path));
      if (headBuf && headBuf.length <= MAX_BODY_BLOB_BYTES) {
        const enclosing = indexEnclosingExports(headBuf.toString("utf8").split("\n"), file.path);
        for (const lineNo of addLines) {
          const sym = enclosing[lineNo - 1];
          if (sym) found.add(sym);
        }
      }
    }

    if (delLines.length > 0) {
      const baseBuf = blobByKey.get(blobCacheKey(diffBaseSha, file.oldPath ?? file.path));
      if (baseBuf && baseBuf.length <= MAX_BODY_BLOB_BYTES) {
        const enclosing = indexEnclosingExports(
          baseBuf.toString("utf8").split("\n"),
          file.oldPath ?? file.path,
        );
        for (const lineNo of delLines) {
          const sym = enclosing[lineNo - 1];
          if (sym) found.add(sym);
        }
      }
    }

    for (const sym of found) {
      if (!fileAdded?.has(sym) && !fileDeleted?.has(sym)) {
        modifiedDecls.push({ symbol: sym, file: file.path });
      }
    }
  }

  const allTargets: SymbolTarget[] = [];
  const seen = new Set<string>();

  for (const item of scan.removedDecls) {
    const key = `${item.file}\0${item.symbol}`;
    if (seen.has(key)) continue;
    seen.add(key);
    const addedIn = scan.addedDeclFiles.get(item.symbol);
    const movedPeers = movedToByPath.get(item.file);
    const movedElsewhere =
      addedIn !== undefined &&
      movedPeers !== undefined &&
      [...addedIn].some((p) => p !== item.file && movedPeers.has(p));
    const reAddedSameFile = addedIn?.has(item.file) ?? false;
    allTargets.push({
      ...item,
      kind: movedElsewhere ? "moved" : reAddedSameFile ? "modified" : "removed",
    });
  }

  for (const item of modifiedDecls) {
    const key = `${item.file}\0${item.symbol}`;
    if (seen.has(key)) continue;
    seen.add(key);
    allTargets.push({ ...item, kind: "modified" });
  }

  const targets = allTargets.slice(0, MAX_GREP_SYMBOLS);
  // Downgrade "removed" candidates still exported at head (overload or `export { sym }`).
  for (const target of targets) {
    if (target.kind !== "removed") continue;
    const headBuf = blobByKey.get(blobCacheKey(headSha, target.file));
    if (headBuf && isExportedInSource(headBuf.toString("utf8"), target.symbol, target.file)) {
      target.kind = "modified";
    }
  }

  return {
    targets,
    overflow: allTargets.slice(MAX_GREP_SYMBOLS).map((item) => item.symbol),
  };
}

/**
 * Exact, universal Git facts computed once during `pregroup --digest`:
 * 1. Byte-identical non-empty changed files at head (sharing a basename).
 * 2. Semantic JSON diff against merge-base ignoring object key and `required` array order.
 * 3. Diff line totals including lockfiles when lockfiles are present.
 * 4. One repo-wide batched `git grep` at head for removed, moved, and modified export callers.
 */
export async function readFacts(
  cwd: string,
  baseSha: string,
  headSha: string,
  files: readonly DiffFile[],
  digest: ChangeDigest,
): Promise<string[]> {
  const facts: string[] = [];
  const diffPaths = new Set(files.map((file) => file.path));
  const fileByPath = new Map(files.map((file) => [file.path, file]));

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

  const exportScan = scanExportDecls(files, digest);

  // Check head blobs of non-deleted files with deleted-only decl candidates to avoid false removals.
  const verifyRemovedPaths = [
    ...new Set(
      exportScan.removedDecls
        .filter((item) => fileByPath.get(item.file)?.status !== "deleted")
        .map((item) => item.file),
    ),
  ];

  const needBaseBlobs =
    modifiedJsonFiles.length > 0 ||
    exportScan.bodyScanFiles.some((entry) => entry.delLines.length > 0);
  // Three-dot diffs compare merge-base against head; resolve merge-base once when reading base blobs.
  const diffBaseSha = needBaseBlobs ? await mergeBase(cwd, baseSha, headSha) : baseSha;

  const blobSpecByKey = new Map<string, BlobSpec>();
  const addBlobSpec = (ref: string, path: string): void => {
    const key = blobCacheKey(ref, path);
    if (!blobSpecByKey.has(key)) blobSpecByKey.set(key, { ref, path });
  };
  for (const path of sameBasePaths) addBlobSpec(headSha, path);
  for (const path of verifyRemovedPaths) addBlobSpec(headSha, path);
  for (const file of modifiedJsonFiles) {
    addBlobSpec(diffBaseSha, file.oldPath ?? file.path);
    addBlobSpec(headSha, file.path);
  }
  for (const entry of exportScan.bodyScanFiles) {
    if (entry.addLines.length > 0) addBlobSpec(headSha, entry.file.path);
    if (entry.delLines.length > 0) addBlobSpec(diffBaseSha, entry.file.oldPath ?? entry.file.path);
  }
  const blobSpecs = [...blobSpecByKey.values()];

  const blobs = blobSpecs.length > 0 ? await readBlobs(cwd, blobSpecs) : [];
  const blobByKey = new Map<string, Buffer | undefined>();
  blobSpecs.forEach((spec, index) => {
    blobByKey.set(blobCacheKey(spec.ref, spec.path), blobs[index]);
  });

  const { targets: exportTargets, overflow: overflowSymbols } = buildExportTargets(
    exportScan,
    digest,
    blobByKey,
    diffBaseSha,
    headSha,
  );

  let grepOutput = "";
  let grepFailed = false;
  if (exportTargets.length > 0) {
    const uniqueSymbols = [...new Set(exportTargets.map((target) => target.symbol))];
    try {
      grepOutput = await git(cwd, [
        "grep",
        "--no-color",
        "--no-line-number",
        "--no-column",
        "--full-name",
        "-z",
        "-I",
        "-F",
        "-w",
        "-o",
        ...uniqueSymbols.flatMap((symbol) => ["-e", symbol]),
        headSha,
        "--",
        ":/",
      ]);
    } catch (error) {
      // Git grep exit code 1 means zero matches; any other error (e.g. exit 128 or maxBuffer) is real.
      if (error instanceof GitError && error.code === 1) {
        grepOutput = "";
      } else {
        grepFailed = true;
      }
    }
  }

  // 1. Byte-identical non-empty files at head.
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

  // 2. Semantic JSON diff (skipping huge blobs, unsafe integers, and duplicate base/head pairs).
  const jsonFacts: string[] = [];
  const reportedJsonHash = new Set<string>();
  for (const file of modifiedJsonFiles) {
    if (hasUnsafeIntegerChange(file)) continue;
    const oldBuf = blobByKey.get(blobCacheKey(diffBaseSha, file.oldPath ?? file.path));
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

  // 3. Diff totals including lockfiles when lockfiles are present.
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

  // 4. Batched export caller hits at head.
  const exportSummaryFacts: string[] = [];
  const exportDetailFacts: string[] = [];
  if (exportTargets.length > 0) {
    if (grepFailed) {
      exportSummaryFacts.push(
        "export caller check skipped (git grep failed); verify callers with git grep",
      );
    } else {
      const filesBySymbol = new Map<string, Set<string>>();
      const prefix = `${headSha}:`;
      for (const line of grepOutput.split("\n")) {
        if (!line) continue;
        const nul = line.indexOf("\0");
        if (nul === -1) continue;
        const rawPath = line.slice(0, nul);
        const symbol = line.slice(nul + 1).replace(/\r$/, "");
        const path = rawPath.startsWith(prefix) ? rawPath.slice(prefix.length) : rawPath;
        let hits = filesBySymbol.get(symbol);
        if (!hits) {
          hits = new Set();
          filesBySymbol.set(symbol, hits);
        }
        hits.add(path);
      }

      const noOutsideCallers: string[] = [];
      for (const target of exportTargets) {
        const allHits = [...(filesBySymbol.get(target.symbol) ?? [])].sort();
        if (target.kind === "removed") {
          exportDetailFacts.push(
            `removed export ${target.symbol} (${target.file}): ${allHits.length === 0 ? "0 refs at head" : `${allHits.length} ref(s) at head (${formatPathList(allHits)})`}`,
          );
        } else {
          const outside = allHits.filter((path) => !diffPaths.has(path));
          if (outside.length > 0) {
            const label = target.kind === "moved" ? "moved export" : "outside callers of";
            exportDetailFacts.push(
              `${label} ${target.symbol} (${target.file}): ${formatPathList(outside)}`,
            );
          } else {
            noOutsideCallers.push(target.symbol);
          }
        }
      }

      if (overflowSymbols.length > 0) {
        exportSummaryFacts.push(
          `unchecked exports (cap ${MAX_GREP_SYMBOLS}): ${formatSymbolList(overflowSymbols)}`,
        );
      }
      if (noOutsideCallers.length > 0) {
        exportSummaryFacts.push(
          `checked exports with no outside callers: ${formatSymbolList(noOutsideCallers)}`,
        );
      }
    }
  }

  // Place totals and export coverage summaries first so the 4k cap never drops `unchecked exports`.
  facts.push(
    ...totalFacts,
    ...exportSummaryFacts,
    ...exportDetailFacts,
    ...identicalFacts,
    ...jsonFacts,
  );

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
