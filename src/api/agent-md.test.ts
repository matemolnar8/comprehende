import assert from "node:assert/strict";
import { mkdtemp } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, it } from "vite-plus/test";
import { cmdIndex } from "../cli/commands.ts";
import { git } from "../git/exec.ts";
import { hunkKey } from "../schema/identity.ts";
import { coveringDocument } from "../test/covering-document.ts";
import { commitRepo, initEmptyRepo, writeRepoFiles } from "../test/init-repo.ts";
import { tempRoots } from "../test/temp-roots.ts";
import { agentClipboardPrompt, agentMd } from "./agent-md.ts";
import { openReview, reviewPayload } from "./live.ts";
import type { ApiReview } from "./types.ts";

const baseSha = "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa";
const headSha = "bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb";
const mergeBaseSha = "cccccccccccccccccccccccccccccccccccccccc";
const roots = tempRoots();

describe("agentClipboardPrompt", () => {
  it("ends on the URL when there is no question", () => {
    const url = "http://127.0.0.1:4567/api/agent/overview.md";
    assert.ok(agentClipboardPrompt(url).endsWith(url));
  });

  it("appends one question after the URL", () => {
    const url = "http://127.0.0.1:4567/api/agent/groups/cookie.md";
    const question = "Why `Lax` and not `Strict`?";
    const prompt = agentClipboardPrompt(url, question);
    assert.ok(prompt.indexOf(url) >= 0);
    assert.ok(prompt.endsWith(question));
    assert.ok(prompt.indexOf(url) < prompt.indexOf(question));
  });
});

describe("agentMd", () => {
  it("gives the agent only the change under review when the base has moved on", async () => {
    const root = await mkdtemp(join(tmpdir(), "comprehende-agent-md-"));
    roots.push(root);
    await initEmptyRepo(root);
    await writeRepoFiles(root, { "README.md": "# shop\n" });
    const fork = await commitRepo(root, "Fork point");

    await git(root, ["switch", "-c", "feat"]);
    await writeRepoFiles(root, { "feat.txt": "feat\n" });
    await commitRepo(root, "Work on the branch");

    await git(root, ["switch", "main"]);
    await writeRepoFiles(root, { "base.txt": "base\n" });
    const baseTip = await commitRepo(root, "Newer work on main");

    const document = coveringDocument(await cmdIndex(root, "main", "feat"));
    const review = reviewPayload(await openReview(root, document));
    assert.equal(review.resolved.baseSha, baseTip);

    const overview = agentMd(review, { kind: "agent-md", target: "overview" });
    const group = agentMd(review, { kind: "agent-md", target: "group", group: "all" });
    assert.ok(overview !== null && group !== null);

    const diffCommand = /^git (diff .+)$/m.exec(overview)?.[1];
    assert.ok(diffCommand !== undefined);
    assert.equal(await git(root, [...diffCommand.split(" "), "--name-only"]), "feat.txt\n");
    assert.match(overview, new RegExp(`^base \\(merge-base\\) +${fork}$`, "m"));
    assert.match(overview, /^Commits:\n- [0-9a-f]+ Work on the branch$/m);
    assert.ok(!overview.includes("Newer work on main"));

    for (const prompt of [overview, group]) assert.ok(!prompt.includes(baseTip));
  });

  it("pins SHAs, orders Steps before Pin, and links groups without patch text", () => {
    const prompt = agentMd(sampleReview(), { kind: "agent-md", target: "overview" });
    assert.ok(prompt !== null);
    assert.ok(prompt.includes(mergeBaseSha));
    assert.ok(prompt.includes(headSha));
    assert.ok(prompt.includes("git diff"));
    assert.ok(prompt.includes("## Steps"));
    assert.ok(prompt.includes("## Pin"));
    assert.ok(prompt.includes("## Review concerns"));
    assert.ok(prompt.indexOf("## Steps") < prompt.indexOf("## Pin"));
    assert.ok(prompt.indexOf("## Pin") < prompt.indexOf("## Review concerns"));
    assert.ok(prompt.includes("groups/cookie.md"));
    assert.ok(prompt.includes("groups/login.md"));
    assert.ok(prompt.includes("Overview and group both have CopyPrompt."));
    assert.ok(prompt.includes("- Why does the helper throw instead of forcing `httpOnly`?"));
    assert.equal(prompt.includes("+++"), false);
    assert.equal(prompt.includes("Hunk refs:"), false);
    assert.doesNotMatch(prompt, /@@ -\d/);
  });

  it("scopes a group prompt to that concern's hunks", () => {
    const prompt = agentMd(sampleReview(), { kind: "agent-md", target: "group", group: "cookie" });
    assert.ok(prompt !== null);
    assert.ok(prompt.includes(mergeBaseSha));
    assert.ok(prompt.includes(headSha));
    assert.ok(prompt.includes("## Steps"));
    assert.ok(prompt.includes("## Pin"));
    assert.ok(prompt.indexOf("## Steps") < prompt.indexOf("## Pin"));
    assert.ok(prompt.includes("src/auth/session.ts@1+1"));
    assert.ok(prompt.includes("src/util.ts -> src/helpers.ts@4+4"));
    assert.ok(prompt.includes("assets/dot.png"));
    assert.doesNotMatch(prompt, /@@/, "refs name start lines and whole files, not @@ ranges");
    assert.ok(prompt.includes("Attention (contract):\nThrows when httpOnly is false."));
    assert.ok(
      prompt.includes("Questions:\n- Why does the helper throw instead of forcing `httpOnly`?"),
    );
    assert.equal(prompt.includes("src/api/login.ts"), false);
    assert.equal(prompt.includes("groups/login.md"), false);
    assert.equal(prompt.includes("+++"), false);
  });

  it("names both paths of each renamed file in the group, and of no other", () => {
    const review = sampleReview();
    review.files.push(
      { path: "src/helpers.ts", oldPath: "src/util.ts", status: "renamed" },
      { path: "src/b.ts", oldPath: "src/a.ts", status: "renamed" },
    );
    const prompt = agentMd(review, { kind: "agent-md", target: "group", group: "cookie" });
    assert.ok(prompt !== null);
    assert.match(prompt, /^Renamed or copied files:\n- src\/util\.ts -> src\/helpers\.ts$/m);
    assert.ok(!prompt.includes("src/a.ts"));
  });

  it("returns null for an unknown group", () => {
    assert.equal(
      agentMd(sampleReview(), { kind: "agent-md", target: "group", group: "missing" }),
      null,
    );
  });

  it("omits silent why, sources, and coverage", () => {
    const review = sampleReview();
    delete review.document.why;
    delete review.document.sources;
    delete review.document.lookFor;
    review.coverage.unassignedCount = 0;
    review.coverage.staleCount = 0;
    review.commits = [];
    const prompt = agentMd(review, { kind: "agent-md", target: "overview" });
    assert.ok(prompt !== null);
    assert.doesNotMatch(prompt, /Sources:/);
    assert.doesNotMatch(prompt, /Things to check:/);
    assert.doesNotMatch(prompt, /Unassigned live hunks/);
    assert.doesNotMatch(prompt, /^Commits:/m);
    assert.match(prompt, /The what \(medium\):/);
  });

  it("omits origin when the repo has no remote", () => {
    const review = sampleReview();
    review.repo = { name: "example", origin: null, root: null };
    const prompt = agentMd(review, { kind: "agent-md", target: "overview" });
    assert.ok(prompt !== null);
    assert.match(prompt, /Repository: example/);
    assert.doesNotMatch(prompt, /^Origin:/m);
    assert.doesNotMatch(prompt, / {3}Origin:/);
  });

  it("gives the agent the URL of a cited source, and keeps a code example of a citation", () => {
    const review = sampleReview();
    review.document.summary = "Reads `[text](source:id)` links.";
    const prompt = agentMd(review, { kind: "agent-md", target: "overview" });
    assert.ok(prompt !== null);
    assert.ok(prompt.includes("[#24](https://github.com/matemolnar8/comprehende/issues/24)"));
    assert.ok(prompt.includes("`[text](source:id)`"));
  });
});

function sampleReview(): ApiReview {
  return {
    document: {
      version: 1,
      source: { baseRef: "main", headRef: "HEAD", range: "main...HEAD" },
      size: "medium",
      title: "Ask AI about this review",
      why: "Ticket #24 needs a prompt a coding agent can paste.",
      summary: "Adds a copy-prompt control to overview and group.",
      lookFor: [
        "[#24](source:s1) asked for a pasteable prompt. Overview and group both have CopyPrompt.",
      ],
      sources: [
        {
          id: "s1",
          kind: "ticket",
          label: "#24",
          title: "Explain with coding agent button",
          gist: "Explain with coding agent button",
          url: "https://github.com/matemolnar8/comprehende/issues/24",
        },
      ],
      groups: [
        {
          id: "cookie",
          title: "Session cookie helper",
          why: "The login route needs one helper.",
          summary: "setSessionCookie applies the required options.",
          attention: { kind: "contract", note: "Throws when httpOnly is false." },
          part: "Session cookie",
          suggestedOrder: 0,
          hunkRefs: [
            "src/auth/session.ts@1+1",
            "assets/dot.png",
            "src/util.ts -> src/helpers.ts@4+4",
          ],
        },
        {
          id: "login",
          title: "Login route",
          why: "The route must set cookies through the helper.",
          summary: "The login route uses setSessionCookie.",
          dependsOn: ["cookie"],
          suggestedOrder: 1,
          hunkRefs: ["src/api/login.ts@10+10"],
        },
      ],
    },
    resolved: {
      baseRef: "main",
      headRef: "HEAD",
      baseSha,
      headSha,
      mergeBaseSha,
    },
    coverage: {
      unassignedCount: 2,
      staleCount: 0,
    },
    groups: [
      {
        id: "cookie",
        title: "Session cookie helper",
        why: "The login route needs one helper.",
        summary: "setSessionCookie applies the required options.",
        attention: { kind: "contract", note: "Throws when httpOnly is false." },
        questions: ["Why does the helper throw instead of forcing `httpOnly`?"],
        dependsOn: [],
        part: "Session cookie",
        sources: [],
        suggestedOrder: 0,
        staleCount: 0,
        added: 12,
        removed: 3,
        skippable: false,
        files: ["src/auth/session.ts", "assets/dot.png", "src/helpers.ts"],
        fileHunks: {
          "src/auth/session.ts": [
            hunkKey({ path: "src/auth/session.ts", oldStart: 1, newStart: 1 }),
          ],
          "assets/dot.png": [hunkKey({ path: "assets/dot.png", oldStart: 0, newStart: 0 })],
          "src/helpers.ts": [
            hunkKey({ path: "src/helpers.ts", oldPath: "src/util.ts", oldStart: 4, newStart: 4 }),
          ],
        },
      },
      {
        id: "login",
        title: "Login route",
        why: "The route must set cookies through the helper.",
        summary: "The login route uses setSessionCookie.",
        questions: [],
        dependsOn: ["cookie"],
        suggestedOrder: 1,
        sources: [],
        staleCount: 0,
        added: 4,
        removed: 1,
        skippable: false,
        files: ["src/api/login.ts"],
        fileHunks: {
          "src/api/login.ts": [hunkKey({ path: "src/api/login.ts", oldStart: 10, newStart: 10 })],
        },
      },
    ],
    buckets: [{ bucket: "code", files: 2, added: 16, removed: 4 }],
    unassigned: {
      hunkCount: 2,
      files: ["README.md"],
      fileHunks: {
        "README.md": [
          hunkKey({ path: "README.md", oldStart: 1, newStart: 1 }),
          hunkKey({ path: "README.md", oldStart: 20, newStart: 20 }),
        ],
      },
    },
    lockfiles: { fileCount: 0, files: [] },
    staleSources: [],
    files: [
      {
        path: "src/auth/session.ts",
        status: "modified",
      },
      { path: "src/api/login.ts", status: "modified" },
    ],
    skipped: [],
    commits: [
      {
        sha: headSha,
        shortSha: headSha.slice(0, 7),
        subject: "Split session cookie helper",
        body: "",
      },
    ],
    repo: {
      name: "comprehende",
      origin: "git@github.com:matemolnar8/comprehende.git",
      root: null,
    },
    themes: [],
  };
}
