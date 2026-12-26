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
  it("reports byte-identical head copies, JSON semantic diffs, and lockfile totals", async () => {
    const root = await mkdtemp(join(tmpdir(), "comprehende-facts-"));
    roots.push(root);
    await initEmptyRepo(root);

    const base = await commitFiles(root, "base", {
      "docs/a/my café.md": "old\n",
      "docs/b/my café.md": "old\n",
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
      "docs/a/my café.md": "new synced copy\n",
      "docs/b/my café.md": "new synced copy\n",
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
    const facts = await readFacts(root, base, head, files);

    assert.ok(
      facts.includes("identical at head: docs/a/my café.md === docs/b/my café.md"),
      `expected identical head copies with space/non-ASCII path in ${JSON.stringify(facts)}`,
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
          fact.includes("= 4 files"),
      ),
      `expected lockfile totals in ${JSON.stringify(facts)}`,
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
    const facts = await readFacts(root, base, head, files);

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
    const facts = await readFacts(root, movedBase, head, files);
    assert.deepEqual(facts, [
      "json semantic diff (config.json): identical ignoring key and required order",
    ]);

    const lockRoot = await mkdtemp(join(tmpdir(), "comprehende-facts-binlock-"));
    roots.push(lockRoot);
    const lockRepo = await createLockfileRepo(lockRoot);
    const lockFiles = await readDiff(lockRepo.root, lockRepo.base, lockRepo.head);
    const lockFacts = await readFacts(lockRepo.root, lockRepo.base, lockRepo.head, lockFiles);
    assert.ok(
      lockFacts.some((fact) => fact.includes("bun.lockb (binary)") && !fact.includes("= 4 files")),
      `expected binary lockfile label without bogus combined line sum in ${JSON.stringify(lockFacts)}`,
    );
  });

  it("bounds large JSON diffs, handles renamed JSON, skips unsafe/exponent numbers and empty copies", async () => {
    const root = await mkdtemp(join(tmpdir(), "comprehende-facts-bounds-"));
    roots.push(root);
    await initEmptyRepo(root);

    const base = await commitFiles(root, "base", {
      "data/big.json": '{"toString": "old"}\n',
      "data/old.json": `${JSON.stringify({ keep1: 1, keep2: 2, keep3: 3, keep4: 4, changed: "a" }, null, 2)}\n`,
      "data/ids.json": '{"id": 12345678901234567890, "v": 1}\n',
      "data/exp.json": '{"big": 9.007199254740992e15, "v": 1}\n',
    });

    await git(root, ["mv", "data/old.json", "data/renamed.json"]);
    const bigArray = Array.from({ length: 3_000 }, (_, i) => i);
    const head = await commitFiles(root, "head", {
      "data/big.json": `${JSON.stringify({ items: bigArray, toString: "new" })}\n`,
      "data/renamed.json": `${JSON.stringify({ keep1: 1, keep2: 2, keep3: 3, keep4: 4, changed: "b" }, null, 2)}\n`,
      "data/ids.json": '{"id": 12345678901234567891, "v": 2}\n',
      "data/exp.json": '{"big": 9.007199254740993e15, "v": 2}\n',
      "pkg/a/empty.txt": "",
      "pkg/b/empty.txt": "",
    });

    const files = await readDiff(root, base, head);
    const facts = await readFacts(root, base, head, files);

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
      !facts.some((fact) => fact.includes("data/exp.json")),
      `must omit JSON diff when an exponent number changes in ${JSON.stringify(facts)}`,
    );
    assert.ok(
      !facts.some((fact) => fact.includes("empty.txt")),
      `must not report empty files as identical copies in ${JSON.stringify(facts)}`,
    );
  });
});
