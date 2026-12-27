import assert from "node:assert/strict";
import { describe, it } from "vite-plus/test";
import type { ReviewDocument, ReviewGroup } from "../schema/types.ts";
import { changesPayload } from "./live.ts";

function group(id: string, extra: Partial<ReviewGroup> = {}): ReviewGroup {
  return {
    id,
    title: id,
    why: "Why.",
    summary: "Summary.",
    suggestedOrder: 0,
    hunkRefs: [{ path: `${id}.ts` }],
    ...extra,
  };
}

function document(extra: Partial<ReviewDocument>): ReviewDocument {
  return {
    version: 1,
    size: "small",
    source: { baseRef: "main", headRef: "feat", baseSha: "a".repeat(40), headSha: "b".repeat(40) },
    title: "Change",
    summary: "What.",
    groups: [],
    ...extra,
  };
}

describe("changesPayload", () => {
  it("lists the files a directory ref holds, not the directory", () => {
    const at = (path: string) => ({
      path,
      oldStart: 1,
      oldLines: 1,
      newStart: 1,
      newLines: 1,
      header: "",
      lines: [],
      patch: "",
    });
    const before = document({
      groups: [
        group("mechanical", { hunkRefs: [{ path: "shots/a.png" }, { path: "shots/b.png" }] }),
      ],
    });
    const after = document({
      groups: [group("mechanical", { hunkRefs: [{ dir: "shots/" }] })],
    });
    const same = [at("shots/a.png"), at("shots/b.png")].map((hunk) => ({
      previous: hunk,
      next: hunk,
    }));
    const payload = changesPayload(before, after, {
      delta: { same, changed: [], reformat: [], added: [], removed: [] },
      groups: new Map(),
      previousGroups: new Map(),
    });
    assert.deepEqual(payload.groups, []);
  });

  it("lists a file under nested directory refs only in the deepest", () => {
    const at = (path: string) => ({
      path,
      oldStart: 1,
      oldLines: 1,
      newStart: 1,
      newLines: 1,
      header: "",
      lines: [],
      patch: "",
    });
    const before = document({
      groups: [group("outer", { hunkRefs: [{ dir: "shots/" }] })],
    });
    const after = document({
      groups: [
        group("outer", { hunkRefs: [{ dir: "shots/" }] }),
        group("inner", { hunkRefs: [{ dir: "shots/linux/" }] }),
      ],
    });
    const same = [at("shots/a.png"), at("shots/linux/b.png")].map((hunk) => ({
      previous: hunk,
      next: hunk,
    }));
    const payload = changesPayload(before, after, {
      delta: { same, changed: [], reformat: [], added: [], removed: [] },
      groups: new Map(),
      previousGroups: new Map(),
    });
    const outer = payload.groups.find((item) => item.id === "outer");
    assert.deepEqual(outer?.files, { added: [], removed: ["shots/linux/b.png"] });
  });

  it("lists the prose, bullets, sources, and groups that differ", () => {
    const previous = document({
      lookFor: ["Old claim."],
      sources: [{ id: "pr", kind: "pr", label: "#1" }],
      groups: [
        group("same"),
        group("auth", {
          summary: "Uses a token.",
          attention: { kind: "risk", note: "Tokens never expire." },
        }),
        group("cache", { attention: { kind: "tradeoff", note: "Stale reads for speed." } }),
        group("flags", { attention: { kind: "product", note: "Flags default on." } }),
      ],
    });
    const current = document({
      summary: "What, now.",
      lookFor: ["Old claim.", "New claim."],
      sources: [{ id: "ticket", kind: "ticket", label: "#2" }],
      groups: [
        group("same"),
        group("auth", {
          summary: "Uses a cookie.",
          attention: { kind: "contract", note: "The cookie drops `Max-Age`." },
        }),
        group("flags"),
        group("retry", {
          suggestedOrder: 1,
          attention: { kind: "risk", note: "Retries do not back off." },
        }),
      ],
    });

    const changes = changesPayload(previous, current, undefined);

    assert.deepEqual(changes.since, { baseSha: "a".repeat(40), headSha: "b".repeat(40) });
    assert.deepEqual(changes.text, { summary: { before: "What.", after: "What, now." } });
    assert.deepEqual(changes.lookFor, { added: ["New claim."], removed: [] });
    assert.deepEqual(changes.sources, { added: ["#2"], removed: ["#1"] });

    const source = { id: "pr", kind: "pr", label: "#1" } as const;
    const reworded = changesPayload(
      document({ sources: [{ ...source, gist: "Adds a token." }] }),
      document({ sources: [{ ...source, gist: "Adds a cookie." }] }),
      undefined,
    );
    assert.deepEqual(reworded.sources, {
      added: ["**#1** Adds a cookie."],
      removed: ["**#1** Adds a token."],
    });
    assert.equal(changes.hunks, undefined);
    assert.deepEqual(
      changes.groups.map((item) => [item.id, item.state]),
      [
        ["auth", "kept"],
        ["flags", "kept"],
        ["retry", "added"],
        ["cache", "removed"],
      ],
    );
    const [auth, flags, retry, cache] = changes.groups;
    assert.deepEqual(auth?.text, { summary: { before: "Uses a token.", after: "Uses a cookie." } });
    assert.deepEqual(auth?.attention, {
      before: { kind: "risk", note: "Tokens never expire." },
      after: { kind: "contract", note: "The cookie drops `Max-Age`." },
    });
    assert.deepEqual(flags?.attention, {
      before: { kind: "product", note: "Flags default on." },
      after: null,
    });
    assert.deepEqual(retry?.attention, {
      before: null,
      after: { kind: "risk", note: "Retries do not back off." },
    });
    assert.equal(cache?.attention, undefined);
  });

  it("shows an added attention, and no change for the same attention", () => {
    const attention = { kind: "risk", note: "Retries do not back off." } as const;
    const added = changesPayload(
      document({ groups: [group("retry")] }),
      document({ groups: [group("retry", { attention })] }),
      undefined,
    );
    assert.deepEqual(added.groups[0]?.attention, { before: null, after: attention });
    const same = changesPayload(
      document({ groups: [group("retry", { attention })] }),
      document({ groups: [group("retry", { attention: { ...attention } })] }),
      undefined,
    );
    assert.deepEqual(same.groups, []);
  });

  it("lists questions that were added or removed, and none for a reordered pair", () => {
    const kept = "Why `SameSite=Lax` and not `Strict`?";
    const dropped = "Why no `Max-Age`?";
    const asked = "Why retry three times?";
    const payload = changesPayload(
      document({ groups: [group("cookie", { questions: [kept, dropped] }), group("calm")] }),
      document({
        groups: [
          group("cookie", { questions: [kept, asked] }),
          group("calm"),
          group("retry", { questions: [asked] }),
        ],
      }),
      undefined,
    );
    const [cookie, retry] = payload.groups;
    assert.deepEqual(cookie?.questions, { added: [asked], removed: [dropped] });
    assert.deepEqual(retry?.questions, { added: [asked], removed: [] });
    const reordered = changesPayload(
      document({ groups: [group("cookie", { questions: [kept, dropped] })] }),
      document({ groups: [group("cookie", { questions: [dropped, kept] })] }),
      undefined,
    );
    assert.deepEqual(reordered.groups, []);
  });

  it("lists rewritten notes, file notes, captions, and stories", () => {
    const review = (word: string) =>
      document({
        parts: [{ name: "auth", summary: `${word} story.` }],
        groups: [
          group("auth", {
            focus: [
              { path: "auth.ts", side: "new", start: 1, end: 2, caption: `${word} caption.` },
            ],
            notes: [{ path: "auth.ts", side: "new", line: 1, body: `${word} note.` }],
            fileNotes: { "auth.ts": `${word} file note.` },
          }),
        ],
      });
    const changes = changesPayload(review("Old"), review("New"), undefined);
    assert.deepEqual(changes.parts, {
      added: ["**auth** New story."],
      removed: ["**auth** Old story."],
    });
    const [auth] = changes.groups;
    assert.deepEqual(auth?.focus, { added: ["New caption."], removed: ["Old caption."] });
    assert.deepEqual(auth?.notes, { added: ["New note."], removed: ["Old note."] });
    assert.deepEqual(auth?.fileNotes, {
      added: ["`auth.ts` New file note."],
      removed: ["`auth.ts` Old file note."],
    });
    assert.deepEqual(changesPayload(review("Old"), review("Old"), undefined).groups, []);
  });

  it("lists a kept group that only lost a hunk", () => {
    const hunk = {
      path: "auth.ts",
      oldStart: 1,
      oldLines: 1,
      newStart: 1,
      newLines: 1,
      header: "",
      lines: [],
      patch: "",
    };
    const review = document({ groups: [group("auth"), group("calm")] });
    const changes = changesPayload(review, review, {
      delta: { same: [], changed: [], reformat: [], added: [], removed: [hunk] },
      groups: new Map(),
      previousGroups: new Map([["auth", [hunk]]]),
    });
    assert.deepEqual(
      changes.groups.map((item) => [item.id, item.hunks]),
      [["auth", { new: 0, changed: 0, reformat: 0, gone: 1 }]],
    );
  });
});
