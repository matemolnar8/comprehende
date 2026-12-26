import assert from "node:assert/strict";
import { rmSync } from "node:fs";
import { mkdtemp } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, describe, it } from "vite-plus/test";
import { readDiff } from "../git/diff.ts";
import { git } from "../git/exec.ts";
import {
  commitRepo,
  createLockfileRepo,
  initEmptyRepo,
  writeRepoFiles,
} from "../test/init-repo.ts";
import { buildDigest } from "./digest.ts";
import { formatFacts, readFacts } from "./facts.ts";

async function commitFiles(
  root: string,
  message: string,
  files: Record<string, string>,
): Promise<string> {
  await writeRepoFiles(root, files);
  return commitRepo(root, message);
}

const roots: string[] = [];

afterAll(() => {
  for (const root of roots) {
    rmSync(root, { recursive: true, force: true });
  }
});

describe("readFacts", () => {
  it("reports byte-identical head copies, JSON semantic diffs, lockfile totals, and export callers", async () => {
    const root = await mkdtemp(join(tmpdir(), "comprehende-facts-"));
    roots.push(root);
    await initEmptyRepo(root);

    const base = await commitFiles(root, "base", {
      "src/lib.ts": [
        "export function removedHelper(): number {",
        "  return 1;",
        "}",
        "export function formatValue(x: number): string {",
        "  return String(x);",
        "}",
        "",
      ].join("\n"),
      "src/caller.ts": [
        'import { formatValue } from "./lib.ts";',
        "export const out = formatValue(42);",
        "",
      ].join("\n"),
      "docs/a/guide.md": "old\n",
      "docs/b/guide.md": "old\n",
      "schema/review.schema.json": `${JSON.stringify(
        {
          required: ["b", "a"],
          properties: { version: { const: 1 }, a: { type: "string" }, b: { type: "string" } },
        },
        null,
        2,
      )}\n`,
      "pnpm-lock.yaml": "lockfileVersion: '9.0'\npackages:\n  a@1.0.0: {}\n",
    });

    const head = await commitFiles(root, "head", {
      "src/lib.ts": [
        "export function formatValue(x: number, prefix = ''): string {",
        "  return `${prefix}${x}`;",
        "}",
        "",
      ].join("\n"),
      "docs/a/guide.md": "new synced copy\n",
      "docs/b/guide.md": "new synced copy\n",
      "schema/review.schema.json": `${JSON.stringify(
        {
          properties: {
            a: { type: "string" },
            b: { type: "string" },
            version: { type: "number", const: 1 },
          },
          required: ["a", "b"],
        },
        null,
        2,
      )}\n`,
      "pnpm-lock.yaml": "lockfileVersion: '9.0'\npackages:\n  a@1.0.0: {}\n  b@2.0.0: {}\n",
    });

    const files = await readDiff(root, base, head);
    const facts = await readFacts(root, base, head, files, buildDigest(files));

    assert.ok(
      facts.includes("identical at head: docs/a/guide.md === docs/b/guide.md"),
      `expected identical head copies in ${JSON.stringify(facts)}`,
    );
    assert.ok(
      facts.includes(
        'json semantic diff (schema/review.schema.json, ignoring key and required order): $.properties.version.type: undefined -> "number"',
      ),
      `expected JSON semantic diff in ${JSON.stringify(facts)}`,
    );
    assert.ok(
      facts.some(
        (fact) =>
          fact.startsWith("totals (incl. lockfiles):") &&
          fact.includes("pnpm-lock.yaml (+1/-0)") &&
          fact.includes("= 5 files"),
      ),
      `expected lockfile totals in ${JSON.stringify(facts)}`,
    );
    assert.ok(
      facts.includes("removed export removedHelper (src/lib.ts): 0 refs at head"),
      `expected removed export fact in ${JSON.stringify(facts)}`,
    );
    assert.ok(
      facts.includes("outside callers of formatValue (src/lib.ts): src/caller.ts"),
      `expected outside caller fact in ${JSON.stringify(facts)}`,
    );

    const formatted = formatFacts(facts);
    assert.match(formatted, /^# Facts\n- /);
    assert.equal(formatFacts([]), "");
  });

  it("reports pure key-order JSON changes as identical and omits non-matching head pairs", async () => {
    const root = await mkdtemp(join(tmpdir(), "comprehende-facts-json-"));
    roots.push(root);
    await initEmptyRepo(root);

    const base = await commitFiles(root, "base", {
      "config.json": `${JSON.stringify({ z: 1, a: 2 }, null, 2)}\n`,
      "a/notes.md": "one\n",
      "b/notes.md": "two\n",
    });

    const head = await commitFiles(root, "head", {
      "config.json": `${JSON.stringify({ a: 2, z: 1 }, null, 2)}\n`,
      "a/notes.md": "one updated\n",
      "b/notes.md": "two updated\n",
    });

    const files = await readDiff(root, base, head);
    const facts = await readFacts(root, base, head, files, buildDigest(files));

    assert.deepEqual(facts, [
      "json semantic diff (config.json): identical ignoring key and required order",
    ]);
  });

  it("compares JSON against merge-base when base has moved ahead, and labels binary lockfiles", async () => {
    const root = await mkdtemp(join(tmpdir(), "comprehende-facts-mergebase-"));
    roots.push(root);
    await initEmptyRepo(root);

    const common = await commitFiles(root, "common", {
      "config.json": `${JSON.stringify({ a: 1, b: 2 }, null, 2)}\n`,
    });
    await git(root, ["checkout", "-b", "feat"]);
    const head = await commitFiles(root, "feat", {
      "config.json": `${JSON.stringify({ b: 2, a: 1 }, null, 2)}\n`,
    });
    await git(root, ["checkout", "main"]);
    const movedBase = await commitFiles(root, "main-moved", {
      "config.json": `${JSON.stringify({ a: 1, b: 999 }, null, 2)}\n`,
    });

    assert.notEqual(movedBase, common);
    const files = await readDiff(root, movedBase, head);
    const facts = await readFacts(root, movedBase, head, files, buildDigest(files));
    assert.deepEqual(facts, [
      "json semantic diff (config.json): identical ignoring key and required order",
    ]);

    const lockRoot = await mkdtemp(join(tmpdir(), "comprehende-facts-binlock-"));
    roots.push(lockRoot);
    const lockRepo = await createLockfileRepo(lockRoot);
    const lockFiles = await readDiff(lockRepo.root, lockRepo.base, lockRepo.head);
    const lockFacts = await readFacts(
      lockRepo.root,
      lockRepo.base,
      lockRepo.head,
      lockFiles,
      buildDigest(lockFiles),
    );
    assert.ok(
      lockFacts.some((fact) => fact.includes("bun.lockb (binary)") && !fact.includes("= 4 files")),
      `expected binary lockfile label without bogus combined line sum in ${JSON.stringify(lockFacts)}`,
    );
  });

  it("tracks body-only edits, edited renames, moved exports, and re-exports accurately", async () => {
    const root = await mkdtemp(join(tmpdir(), "comprehende-facts-exports-"));
    roots.push(root);
    await initEmptyRepo(root);

    const base = await commitFiles(root, "base", {
      "src/pair.ts": [
        "export function alphaFn(): number {",
        "  return 1;",
        "}",
        "export function betaFn(): number {",
        "  return 2;",
        "}",
        "",
      ].join("\n"),
      "src/oldName.ts": [
        "export function renamedTarget(x: number): number {",
        "  return x + 1;",
        "}",
        "",
      ].join("\n"),
      "src/origin.ts": [
        "export function movedHelper(): string {",
        "  return 'a';",
        "}",
        "export const stillExported = 1;",
        "",
      ].join("\n"),
      "src/constEnum.ts": [
        "export const enum Color {",
        "  Red = 1,",
        "}",
        "export default class extends Error {}",
        "",
      ].join("\n"),
      "src/pymod.py": [
        "class Box:",
        "    def inner_method(self):",
        "        return 1",
        "def top_func():",
        "    return 2",
        "",
      ].join("\n"),
      "src/consumers.ts": [
        'import { alphaFn, betaFn } from "./pair.ts";',
        'import { renamedTarget } from "./oldName.ts";',
        'import { movedHelper, stillExported } from "./origin.ts";',
        'import { Color } from "./constEnum.ts";',
        "export const used = [alphaFn(), betaFn(), renamedTarget(1), movedHelper(), stillExported, Color.Red];",
        "",
      ].join("\n"),
      "src/py_consumer.py": "from pymod import top_func\nprint(top_func())\n",
      "docs/guide.md": "```ts\nexport function docOnly(): void {}\n```\n",
    });

    await git(root, ["mv", "src/oldName.ts", "src/newName.ts"]);
    const head = await commitFiles(root, "head", {
      // Body-only edit inside betaFn, within 3 lines of export function betaFn.
      "src/pair.ts": [
        "export function alphaFn(): number {",
        "  return 1;",
        "}",
        "export function betaFn(): number {",
        "  return 20;",
        "}",
        "",
      ].join("\n"),
      // Renamed file with body-only edit.
      "src/newName.ts": [
        "export function renamedTarget(x: number): number {",
        "  return x + 2;",
        "}",
        "",
      ].join("\n"),
      // movedHelper moved to dest.ts (declaration line matches as moved);
      // stillExported converted to `export { stillExported }`.
      "src/origin.ts": ["const stillExported = 2;", "export { stillExported };", ""].join("\n"),
      "src/dest.ts": ["export function movedHelper(): string {", "  return 'b';", "}", ""].join(
        "\n",
      ),
      // const enum edit and default class extends edit.
      "src/constEnum.ts": [
        "export const enum Color {",
        "  Red = 1,",
        "  Blue = 2,",
        "}",
        "export default class extends TypeError {}",
        "",
      ].join("\n"),
      // Python indented method vs top-level function.
      "src/pymod.py": [
        "class Box:",
        "    def inner_method(self):",
        "        return 10",
        "def top_func():",
        "    return 20",
        "",
      ].join("\n"),
      // Docs code fence removal must never trigger export facts.
      "docs/guide.md": "```ts\n// removed\n```\n",
    });

    const files = await readDiff(root, base, head);
    const facts = await readFacts(root, base, head, files, buildDigest(files));

    assert.ok(
      facts.includes("outside callers of betaFn (src/pair.ts): src/consumers.ts"),
      `expected betaFn outside caller in ${JSON.stringify(facts)}`,
    );
    assert.ok(
      !facts.some((fact) => fact.includes("alphaFn")),
      `must not blame unchanged alphaFn in ${JSON.stringify(facts)}`,
    );
    assert.ok(
      facts.includes("outside callers of renamedTarget (src/newName.ts): src/consumers.ts"),
      `expected renamedTarget outside caller in ${JSON.stringify(facts)}`,
    );
    assert.ok(
      facts.includes("moved export movedHelper (src/origin.ts): src/consumers.ts"),
      `expected movedHelper fact in ${JSON.stringify(facts)}`,
    );
    assert.ok(
      facts.includes("outside callers of stillExported (src/origin.ts): src/consumers.ts"),
      `expected stillExported downgraded from removed to outside callers in ${JSON.stringify(facts)}`,
    );
    assert.ok(
      !facts.some((fact) => fact.includes("removed export stillExported")),
      `must not report stillExported as removed in ${JSON.stringify(facts)}`,
    );
    assert.ok(
      facts.includes("outside callers of Color (src/constEnum.ts): src/consumers.ts"),
      `expected Color from const enum in ${JSON.stringify(facts)}`,
    );
    assert.ok(
      !facts.some((fact) => fact.includes(" of enum ") || fact.includes(" of extends ")),
      `must not capture keywords enum/extends in ${JSON.stringify(facts)}`,
    );
    assert.ok(
      facts.includes("outside callers of top_func (src/pymod.py): src/py_consumer.py"),
      `expected top-level Python def in ${JSON.stringify(facts)}`,
    );
    assert.ok(
      !facts.some((fact) => fact.includes("inner_method") || fact.includes("docOnly")),
      `must skip indented Python method and docs code fences in ${JSON.stringify(facts)}`,
    );
  });

  it("works from a subdirectory, ignores user grep config, and handles non-ASCII space paths", async () => {
    const root = await mkdtemp(join(tmpdir(), "comprehende-facts-env-"));
    roots.push(root);
    await initEmptyRepo(root);

    await git(root, ["config", "grep.lineNumber", "true"]);
    await git(root, ["config", "grep.column", "true"]);
    await git(root, ["config", "color.grep", "always"]);

    const base = await commitFiles(root, "base", {
      "pkg/sub/keep.txt": "ok\n",
      "src/my café.ts": [
        "export function cafeHelper(): number {",
        "  return 1;",
        "}",
        "export function droppedFn(): number {",
        "  return 2;",
        "}",
        "",
      ].join("\n"),
      "src/use café.ts": [
        'import { cafeHelper, droppedFn } from "./my café.ts";',
        "export const v = cafeHelper() + droppedFn();",
        "",
      ].join("\n"),
    });

    const head = await commitFiles(root, "head", {
      "src/my café.ts": ["export function cafeHelper(): number {", "  return 99;", "}", ""].join(
        "\n",
      ),
    });

    const subCwd = join(root, "pkg", "sub");
    const files = await readDiff(subCwd, base, head);
    const facts = await readFacts(subCwd, base, head, files, buildDigest(files));

    assert.ok(
      facts.includes(
        "removed export droppedFn (src/my café.ts): 1 ref(s) at head (src/use café.ts)",
      ),
      `expected repo-wide grep hit for droppedFn from subdir in ${JSON.stringify(facts)}`,
    );
    assert.ok(
      facts.includes("outside callers of cafeHelper (src/my café.ts): src/use café.ts"),
      `expected outside caller for cafeHelper with space/non-ASCII path in ${JSON.stringify(facts)}`,
    );
  });

  it("bounds large JSON diffs, handles renamed JSON and unsafe integers, skips empty copies, and reports symbol cap", async () => {
    const root = await mkdtemp(join(tmpdir(), "comprehende-facts-bounds-"));
    roots.push(root);
    await initEmptyRepo(root);

    const manyBase = Array.from(
      { length: 34 },
      (_, i) => `export function sym_${String(i).padStart(2, "0")}(): number { return ${i}; }`,
    ).join("\n");
    const base = await commitFiles(root, "base", {
      "data/big.json": '{"toString": "old"}\n',
      "data/old.json": `${JSON.stringify({ keep1: 1, keep2: 2, keep3: 3, keep4: 4, changed: "a" }, null, 2)}\n`,
      "data/ids.json": '{"id": 12345678901234567890, "v": 1}\n',
      "src/many.ts": `${manyBase}\n`,
    });

    await git(root, ["mv", "data/old.json", "data/renamed.json"]);
    const bigArray = Array.from({ length: 3_000 }, (_, i) => i);
    const head = await commitFiles(root, "head", {
      "data/big.json": `${JSON.stringify({ items: bigArray, toString: "new" })}\n`,
      "data/renamed.json": `${JSON.stringify({ keep1: 1, keep2: 2, keep3: 3, keep4: 4, changed: "b" }, null, 2)}\n`,
      "data/ids.json": '{"id": 12345678901234567891, "v": 2}\n',
      "pkg/a/__init__.py": "",
      "pkg/b/__init__.py": "",
      "src/many.ts": "// all removed\n",
    });

    const files = await readDiff(root, base, head);
    const facts = await readFacts(root, base, head, files, buildDigest(files));

    const bigFact = facts.find((fact) => fact.includes("data/big.json"));
    assert.ok(bigFact !== undefined, `expected bounded big.json fact in ${JSON.stringify(facts)}`);
    assert.ok(bigFact.includes("[...3000 items]"), `expected summarized array in ${bigFact}`);
    assert.ok(bigFact.length <= 400, `expected bounded JSON fact length, got ${bigFact.length}`);

    assert.ok(
      facts.includes(
        'json semantic diff (data/renamed.json, ignoring key and required order): $.changed: "a" -> "b"',
      ),
      `expected renamed JSON diff in ${JSON.stringify(facts)}`,
    );
    assert.ok(
      !facts.some((fact) => fact.includes("data/ids.json")),
      `must omit JSON diff when an unsafe integer changes in ${JSON.stringify(facts)}`,
    );
    assert.ok(
      !facts.some((fact) => fact.includes("__init__.py")),
      `must not report empty __init__.py files as identical copies in ${JSON.stringify(facts)}`,
    );
    const overflowLine = facts.find((fact) => fact.startsWith("unchecked exports (cap 24):"));
    assert.ok(
      overflowLine !== undefined,
      `expected unchecked exports line in ${JSON.stringify(facts)}`,
    );
    assert.ok(
      overflowLine.includes("sym_24") &&
        overflowLine.includes("sym_33") &&
        !overflowLine.includes("(+"),
      `expected all 10 unchecked exports listed without (+N more) in ${overflowLine}`,
    );
  });

  it("isolates sibling/private edits, ignores new multi-line exports, tracks verbatim moves, and prioritizes export facts over JSON diffs", async () => {
    const root = await mkdtemp(join(tmpdir(), "comprehende-facts-r2-"));
    roots.push(root);
    await initEmptyRepo(root);

    const movedBlock = [
      "export function verbatimMovedHelper(input: string): string {",
      "  return input.trim().toLowerCase().replaceAll(' ', '-');",
      "}",
    ].join("\n");
    const jsonBase: Record<string, string> = {};
    const jsonHead: Record<string, string> = {};
    for (let i = 0; i < 16; i++) {
      const name = `cfg/file-${String(i).padStart(2, "0")}.json`;
      jsonBase[name] = `${JSON.stringify({ payload: `old-${"x".repeat(60)}-${i}` })}\n`;
      jsonHead[name] = `${JSON.stringify({ payload: `new-${"y".repeat(60)}-${i}` })}\n`;
    }

    const base = await commitFiles(root, "base", {
      ...jsonBase,
      "src/siblings.ts": [
        "export function alphaFn(): number {",
        "  return 1;",
        "}",
        "export function betaFn(): number {",
        "  return 2;",
        "}",
        "export function goneFn(): number {",
        "  return 3;",
        "}",
        "function privateHelper(): number {",
        "  return 4;",
        "}",
        "const privateFlag = false;",
        "export const keepPrivate = [privateHelper(), privateFlag];",
        "",
      ].join("\n"),
      "src/additions.ts": "export const anchor = 1;\n",
      "src/zed.ts": ["export function zedFn(): number {", "  return 1;", "}", ""].join("\n"),
      "src/moveSrc.ts": [
        movedBlock,
        "export const stayOne = 'alpha';",
        "export const stayTwo = 'beta';",
        "export const stayThree = 'gamma';",
        "export const stayFour = 'delta';",
        "export const stayFive = 'epsilon';",
        "export const staySix = 'zeta';",
        "",
      ].join("\n"),
      "src/useAll.ts": [
        'import { alphaFn, betaFn, goneFn } from "./siblings.ts";',
        'import { zedFn } from "./zed.ts";',
        'import { verbatimMovedHelper } from "./moveSrc.ts";',
        "export const out = [alphaFn(), betaFn(), goneFn(), zedFn(), verbatimMovedHelper('Hi')];",
        "",
      ].join("\n"),
    });

    const thirtyNewExports = Array.from(
      { length: 30 },
      (_, i) =>
        `export function brandNew_${String(i).padStart(2, "0")}(): number {\n  return ${i};\n}`,
    ).join("\n");

    const head = await commitFiles(root, "head", {
      ...jsonHead,
      // Edit betaFn signature + body, delete goneFn, and edit privateHelper/privateFlag while leaving alphaFn untouched.
      "src/siblings.ts": [
        "export function alphaFn(): number {",
        "  return 1;",
        "}",
        "export function betaFn(mult = 1): number {",
        "  return 20 * mult;",
        "}",
        "function privateHelper(): number {",
        "  return 40;",
        "}",
        "const privateFlag = true;",
        "export const keepPrivate = [privateHelper(), privateFlag];",
        "",
      ].join("\n"),
      "src/additions.ts": `export const anchor = 1;\n${thirtyNewExports}\n`,
      "src/zed.ts": ["export function zedFn(): number {", "  return 99;", "}", ""].join("\n"),
      "src/moveSrc.ts": [
        "export const stayOne = 'alpha';",
        "export const stayTwo = 'beta';",
        "export const stayThree = 'gamma';",
        "export const stayFour = 'delta';",
        "export const stayFive = 'epsilon';",
        "export const staySix = 'zeta';",
        "",
      ].join("\n"),
      "src/moveDst.ts": `${movedBlock}\n`,
    });

    const files = await readDiff(root, base, head, { moved: true });
    const digest = buildDigest(files);
    assert.equal(
      digest.files.find((entry) => entry.path === "src/moveDst.ts")?.kind,
      "move",
      "expected verbatim destination file to be classified as kind 'move'",
    );
    const facts = await readFacts(root, base, head, files, digest);

    assert.ok(
      !facts.some((fact) => fact.includes("alphaFn")),
      `must not blame untouched alphaFn in ${JSON.stringify(facts)}`,
    );
    assert.ok(
      facts.includes("outside callers of betaFn (src/siblings.ts): src/useAll.ts"),
      `expected betaFn caller in ${JSON.stringify(facts)}`,
    );
    assert.ok(
      facts.includes("removed export goneFn (src/siblings.ts): 1 ref(s) at head (src/useAll.ts)"),
      `expected removed export goneFn kept ahead of 16 JSON diffs in ${JSON.stringify(facts)}`,
    );
    assert.ok(
      facts.includes("outside callers of zedFn (src/zed.ts): src/useAll.ts"),
      `expected zedFn caller not crowded out by 30 brand-new multi-line exports in ${JSON.stringify(facts)}`,
    );
    assert.ok(
      facts.includes("moved export verbatimMovedHelper (src/moveSrc.ts): src/useAll.ts"),
      `expected verbatim moved export fact in ${JSON.stringify(facts)}`,
    );
    assert.ok(
      !facts.some((fact) => fact.includes("brandNew_")),
      `must not treat brand-new exports as modified in ${JSON.stringify(facts)}`,
    );
  });

  it("does not blame untouched exports on blank lines, call-expression closers, Python appends, or distant top-level edits", async () => {
    const root = await mkdtemp(join(tmpdir(), "comprehende-facts-enclosing-"));
    roots.push(root);
    await initEmptyRepo(root);

    const base = await commitFiles(root, "base", {
      "src/schemas.ts": [
        "const z = { object: (x: unknown) => x };",
        "export const userSchema = z.object({",
        "  id: 'string',",
        "});",
        "",
        "export const goneSchema = z.object({",
        "  old: 'string',",
        "});",
        "",
      ].join("\n"),
      "src/distant.ts": [
        "export function alphaFn(): number {",
        "  return 1;",
        "}",
        "// comment 1",
        "// comment 2",
        "// comment 3",
        "// comment 4",
        "const state = { value: 1 };",
        "const sideEffect = (n: number) => n;",
        "sideEffect(1);",
        "state.value = 1;",
        "",
      ].join("\n"),
      "src/py_append.py": [
        "def last_py():",
        "    return 1",
        "",
        "def typed_py(",
        "    value: int,",
        ") -> int:",
        "    return value + 1",
        "",
      ].join("\n"),
      "src/react_comp.tsx": [
        "export function Card({",
        "  title,",
        "}: { title: string }) {",
        "  return title;",
        "}",
        "",
      ].join("\n"),
      "src/callers.ts": [
        'import { userSchema, goneSchema } from "./schemas.ts";',
        'import { alphaFn } from "./distant.ts";',
        'import { Card } from "./react_comp.tsx";',
        "export const used = [userSchema, goneSchema, alphaFn(), Card];",
        "",
      ].join("\n"),
      "src/py_caller.py":
        "from py_append import last_py, typed_py\nprint(last_py(), typed_py(1))\n",
    });

    const head = await commitFiles(root, "head", {
      // Delete goneSchema and append newSchema after untouched userSchema.
      "src/schemas.ts": [
        "const z = { object: (x: unknown) => x };",
        "export const userSchema = z.object({",
        "  id: 'string',",
        "});",
        "",
        "export const newSchema = z.object({",
        "  fresh: 'string',",
        "});",
        "",
      ].join("\n"),
      // Edit top-level statements separated from alphaFn by 4 comment lines (outside -U3).
      "src/distant.ts": [
        "export function alphaFn(): number {",
        "  return 1;",
        "}",
        "// comment 1",
        "// comment 2",
        "// comment 3",
        "// comment 4",
        "const state = { value: 1 };",
        "const sideEffect = (n: number) => n;",
        "sideEffect(2);",
        "state.value = 2;",
        "",
      ].join("\n"),
      // Append a new Python function after untouched last_py and edit body after `) -> int:`.
      "src/py_append.py": [
        "def last_py():",
        "    return 1",
        "",
        "def typed_py(",
        "    value: int,",
        ") -> int:",
        "    return value + 2",
        "",
        "def added_py():",
        "    return 2",
        "",
      ].join("\n"),
      // Edit body of destructured-props React component after `}: Props) {`.
      "src/react_comp.tsx": [
        "export function Card({",
        "  title,",
        "}: { title: string }) {",
        "  return title.trim();",
        "}",
        "",
      ].join("\n"),
    });

    const files = await readDiff(root, base, head, { moved: true });
    const facts = await readFacts(root, base, head, files, buildDigest(files));

    assert.ok(
      !facts.some((fact) => fact.includes("userSchema")),
      `must not blame untouched userSchema in ${JSON.stringify(facts)}`,
    );
    assert.ok(
      !facts.some((fact) => fact.includes("alphaFn")),
      `must not blame untouched alphaFn across distant top-level edits in ${JSON.stringify(facts)}`,
    );
    assert.ok(
      !facts.some((fact) => fact.includes("last_py")),
      `must not blame untouched Python last_py on append in ${JSON.stringify(facts)}`,
    );
    assert.ok(
      facts.includes(
        "removed export goneSchema (src/schemas.ts): 1 ref(s) at head (src/callers.ts)",
      ),
      `expected removed goneSchema fact in ${JSON.stringify(facts)}`,
    );
    assert.ok(
      facts.includes("outside callers of Card (src/react_comp.tsx): src/callers.ts"),
      `expected Card body edit across destructured props opener in ${JSON.stringify(facts)}`,
    );
    assert.ok(
      facts.includes("outside callers of typed_py (src/py_append.py): src/py_caller.py"),
      `expected typed_py body edit across ') -> int:' opener in ${JSON.stringify(facts)}`,
    );
  });

  it("ignores non-exported TS classes, keeps duplicate export names across files, and skips exponent JSON numbers", async () => {
    const root = await mkdtemp(join(tmpdir(), "comprehende-facts-bugbot-"));
    roots.push(root);
    await initEmptyRepo(root);

    const base = await commitFiles(root, "base", {
      "src/privateClass.ts": [
        "class InternalBox {",
        "  get(): number { return 1; }",
        "}",
        "export class PublicBox {",
        "  get(): number { return 1; }",
        "}",
        "",
      ].join("\n"),
      "src/a.ts": [
        "export function sharedName(): number {",
        "  return 1;",
        "}",
        "export const unrelatedRun = 1;",
        "",
      ].join("\n"),
      "src/b.ts": ["export function sharedName(): number {", "  return 2;", "}", ""].join("\n"),
      "src/use.ts": [
        'import { PublicBox } from "./privateClass.ts";',
        'import { sharedName as aName, unrelatedRun } from "./a.ts";',
        'import { sharedName as bName } from "./b.ts";',
        "export const out = [new PublicBox(), aName(), bName(), unrelatedRun];",
        "",
      ].join("\n"),
      "data/exp.json": '{"big": 9.007199254740992e15, "v": 1}\n',
    });

    const head = await commitFiles(root, "head", {
      // Edit private InternalBox and downgrade PublicBox to a non-exported class.
      "src/privateClass.ts": [
        "class InternalBox {",
        "  get(): number { return 2; }",
        "}",
        "class PublicBox {",
        "  get(): number { return 1; }",
        "}",
        "",
      ].join("\n"),
      "src/a.ts": ["export function sharedName(): number {", "  return 10;", "}", ""].join("\n"),
      "src/b.ts": [
        "export function sharedName(): number {",
        "  return 20;",
        "}",
        "export function unrelatedRun(): void {}",
        "",
      ].join("\n"),
      "data/exp.json": '{"big": 9.007199254740993e15, "v": 2}\n',
    });

    const files = await readDiff(root, base, head, { moved: true });
    const facts = await readFacts(root, base, head, files, buildDigest(files));

    assert.ok(
      !facts.some((fact) => fact.includes("InternalBox")),
      `must not treat private TS class InternalBox as an export in ${JSON.stringify(facts)}`,
    );
    assert.ok(
      facts.includes(
        "removed export PublicBox (src/privateClass.ts): 2 ref(s) at head (src/privateClass.ts, src/use.ts)",
      ),
      `must report PublicBox as removed when only a non-exported class remains in ${JSON.stringify(facts)}`,
    );
    assert.ok(
      facts.includes("outside callers of sharedName (src/a.ts): src/use.ts") &&
        facts.includes("outside callers of sharedName (src/b.ts): src/use.ts"),
      `must keep duplicate export name across both files in ${JSON.stringify(facts)}`,
    );
    assert.ok(
      facts.includes(
        "removed export unrelatedRun (src/a.ts): 2 ref(s) at head (src/b.ts, src/use.ts)",
      ),
      `must keep unrelated same-name export as removed (not moved) in ${JSON.stringify(facts)}`,
    );
    assert.ok(
      !facts.some((fact) => fact.includes("data/exp.json")),
      `must skip JSON diff when exponent number changes in ${JSON.stringify(facts)}`,
    );
  });
});
