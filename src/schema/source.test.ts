import assert from "node:assert/strict";
import fc from "fast-check";
import { describe, it } from "vite-plus/test";
import {
  citationIds,
  documentCitationRefs,
  groupIdForPinnedSource,
  groupSourceIds,
  isLinePinned,
  parseSourceHref,
  sourceCitationErrors,
  textLineCount,
} from "./source.ts";
import type { ReviewDocument, Source } from "./types.ts";

const group = {
  id: "g1",
  title: "CLI",
  why: "The command exists.",
  summary: "Adds a command.",
  suggestedOrder: 0,
  hunkRefs: [],
};

function doc(over: Partial<ReviewDocument>): ReviewDocument {
  return {
    version: 1,
    source: { baseRef: "main", headRef: "HEAD" },
    size: "small",
    title: "Review command",
    summary: "Adds a review command.",
    groups: [group],
    ...over,
  };
}

describe("citationIds", () => {
  it("reads source: hrefs from markdown links", () => {
    assert.deepEqual(
      citationIds(
        "Reviewers asked for [a cap on retries](source:s2), and [#24](source:s1) tracks the feature.",
      ),
      ["s2", "s1"],
    );
  });

  it("ignores ordinary links", () => {
    assert.deepEqual(citationIds("See [the ticket](https://example.test/24)."), []);
  });

  it("ignores source syntax inside inline code spans and fenced code blocks", () => {
    assert.deepEqual(
      citationIds("Write `[text](source:id)` or `` `[a](source:b)` `` to cite a source."),
      [],
    );
    assert.deepEqual(
      citationIds(
        "Example:\n```md\nSee [text](source:fenced)\n```\nAnd tilde:\n~~~\n[x](source:tilde)\n~~~",
      ),
      [],
    );
    assert.deepEqual(
      citationIds(
        "Use `[text](source:id)` in prose; see [PR #24](source:s1) and [`code`](source:s2).",
      ),
      ["s1", "s2"],
    );
  });

  it("handles unmatched backticks, escaped backticks, and code adjacent to parens", () => {
    assert.deepEqual(citationIds("Stray ` here; see [PR #24](source:s1)."), ["s1"]);
    assert.deepEqual(citationIds("Escaped \\`[PR #24](source:s1)\\`."), ["s1"]);
    assert.deepEqual(citationIds("Not a link: [text]`mid`(source:id) or [text](`source:id`)."), []);
    assert.deepEqual(
      citationIds("Unclosed fence:\n```\n[text](source:unclosed)\n[other](source:still-in-fence)"),
      [],
    );
    assert.deepEqual(
      citationIds(
        "Backtick in info string is inline: ```[text](source:id)``` then [ok](source:s1)",
      ),
      ["s1"],
    );
    assert.deepEqual(citationIds("- ```\n  [x](source:bad)\n  ```\n- [y](source:ok)"), ["ok"]);
  });

  it("never extracts citations wrapped in inline code or fenced blocks while keeping surrounding citations", () => {
    const idArb = fc.stringMatching(/^[a-z][a-z0-9-]{0,12}$/);
    const labelArb = fc.stringMatching(/^[a-zA-Z0-9 #._-]{1,20}$/);

    fc.assert(
      fc.property(
        idArb,
        idArb,
        labelArb,
        fc.integer({ min: 1, max: 4 }),
        fc.constantFrom("`", "~"),
        (codeId, realId, label, ticks, fenceChar) => {
          const delim = "`".repeat(ticks);
          const inline = `${delim}[${label}](source:${codeId})${delim}`;
          assert.deepEqual(citationIds(inline), []);
          assert.deepEqual(citationIds(`${inline} and [${label}](source:${realId})`), [realId]);

          const fence = fenceChar.repeat(Math.max(3, ticks));
          const fenced = `${fence}\n[${label}](source:${codeId})\n${fence}\n[${label}](source:${realId})`;
          assert.deepEqual(citationIds(fenced), [realId]);
        },
      ),
    );
  });
});

describe("parseSourceHref", () => {
  it("reads a source id and rejects other schemes", () => {
    assert.equal(parseSourceHref("source:s1"), "s1");
    assert.equal(parseSourceHref("source:"), undefined);
    assert.equal(parseSourceHref("https://example.test"), undefined);
  });
});

describe("sourceCitationErrors", () => {
  it("fails unknown ids and accepts known ones", () => {
    const unknown = doc({
      why: "See [#24](source:s1).",
    });
    assert.match(sourceCitationErrors(unknown).join("\n"), /unknown id "s1" in why/);

    const known = doc({
      why: "See [#24](source:s1).",
      sources: [{ id: "s1", kind: "ticket", label: "#24" }],
    });
    assert.deepEqual(sourceCitationErrors(known), []);
  });

  it("names lookFor and attention locations", () => {
    const result = sourceCitationErrors(
      doc({
        lookFor: ["Check [the ticket](source:missing-doc)."],
        groups: [
          {
            ...group,
            attention: { kind: "risk", note: "Check [the flag](source:missing)." },
          },
        ],
      }),
    );
    assert.match(result.join("\n"), /in lookFor\[0\]/);
    assert.match(result.join("\n"), /groups\[0\]\.attention\.note/);
  });

  it("ignores inline-code citation examples in attention notes", () => {
    const valid = doc({
      sources: [{ id: "s1", kind: "ticket", label: "#24" }],
      groups: [
        {
          ...group,
          attention: {
            kind: "contract",
            note: "Parser now ignores `[text](source:id)` examples while keeping [#24](source:s1).",
          },
        },
      ],
    });
    assert.deepEqual(sourceCitationErrors(valid), []);
  });
});

describe("documentCitationRefs", () => {
  it("walks document and group prose", () => {
    const refs = documentCitationRefs(
      doc({
        why: "[one](source:s1)",
        summary: "[two](source:s2)",
        lookFor: ["[four](source:s4)"],
        parts: [{ name: "Flags", summary: "[five](source:s5)" }],
        groups: [{ ...group, why: "[three](source:s3)", summary: "plain" }],
      }),
    );
    assert.deepEqual(
      refs.map((ref) => `${ref.where}:${ref.id}`),
      ["why:s1", "summary:s2", "lookFor[0]:s4", "parts[0].summary:s5", "groups[0].why:s3"],
    );
  });
});

describe("isLinePinned", () => {
  it("requires path, side, and line on a pr-comment", () => {
    assert.equal(
      isLinePinned({
        id: "s2",
        kind: "pr-comment",
        label: "alice",
        author: "alice",
        body: "cap retries",
        path: "src/cli/main.ts",
        side: "new",
        line: 12,
      }),
      true,
    );
    assert.equal(
      isLinePinned({
        id: "s2",
        kind: "pr-comment",
        label: "alice",
        author: "alice",
        body: "a conversation comment",
      }),
      false,
    );
  });
});

describe("groupSourceIds", () => {
  it("collects inline citations from all group prose fields when group.sources is omitted", () => {
    assert.deepEqual(
      groupSourceIds({
        ...group,
        summary: "Adds retry logic.",
        attention: { kind: "contract", note: "Capped per [review](source:s1)." },
        questions: ["Does [the ticket](source:s2) require jitter?"],
        focus: [
          { path: "src/retry.ts", side: "new", start: 1, end: 5, caption: "See [PR](source:s3)." },
        ],
        notes: [{ path: "src/retry.ts", side: "new", line: 3, body: "From [comment](source:s4)." }],
        fileNotes: { "src/retry.ts": "Matches [spec](source:s5)." },
      }),
      ["s1", "s2", "s3", "s4", "s5"],
    );
  });

  it("merges explicit uncited group.sources with inline citations without duplicates", () => {
    assert.deepEqual(
      groupSourceIds({
        ...group,
        sources: ["s3", "s2"],
        why: "[#24](source:s1) asks for a retry, matching [the earlier note](source:s2).",
        summary: "Adds retry logic for [#24](source:s1).",
      }),
      ["s3", "s2", "s1"],
    );
  });
});

describe("groupIdForPinnedSource", () => {
  const pin: Source = {
    id: "s1",
    kind: "pr-comment",
    label: "alice on PR #24",
    author: "alice",
    body: "Please cap retries.",
    path: "src/retry.ts",
    side: "new",
    line: 8,
  };

  it("prefers a group that cites the pinned comment inline even without group.sources", () => {
    const document = doc({
      sources: [pin],
      groups: [
        {
          ...group,
          id: "shared-other",
          hunkRefs: [{ path: "src/retry.ts" }],
        },
        {
          ...group,
          id: "retry",
          why: "[alice](source:s1) asked to cap retries.",
          hunkRefs: [{ path: "src/retry.ts" }],
        },
      ],
    });
    assert.equal(groupIdForPinnedSource(document, pin), "retry");
  });

  it("falls back to a group that cites the pinned comment inline when no hunk ref covers its path", () => {
    const document = doc({
      sources: [pin],
      groups: [
        {
          ...group,
          id: "retry",
          summary: "Caps retries as [alice](source:s1) asked.",
          hunkRefs: [{ path: "src/other.ts" }],
        },
      ],
    });
    assert.equal(groupIdForPinnedSource(document, pin), "retry");
  });
});

describe("textLineCount", () => {
  it("counts lines the way git files are stored", () => {
    assert.equal(textLineCount(""), 0);
    assert.equal(textLineCount("a\n"), 1);
    assert.equal(textLineCount("a\nb\n"), 2);
    assert.equal(textLineCount("a\nb"), 2);
  });
});
