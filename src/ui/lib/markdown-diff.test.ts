import assert from "node:assert/strict";
import type { ElementContent } from "hast";
import { describe, it } from "vite-plus/test";
import type { DiffLine } from "../../schema/types.ts";
import {
  cellPins,
  codeLineSpan,
  markNodes,
  markdownFileRows,
  markdownLineTarget,
  markdownRows,
  markdownUnits,
  partitionCodePins,
  patchChanges,
  patchSpans,
  rangeOverlapsDraft,
  rowGap,
  rowsInSpans,
  tableDraftRowIndex,
  tableRowIndexForLine,
  tableRowPins,
  wordMarks,
  type MdCell,
  type MdRow,
} from "./markdown-diff.ts";

function hunk(oldStart: number, newStart: number, body: string[]) {
  let oldNumber = oldStart;
  let newNumber = newStart;
  const lines: DiffLine[] = body.map((raw) => {
    const text = raw.slice(1);
    if (raw.startsWith("+")) {
      return { kind: "add", oldNumber: null, newNumber: newNumber++, text };
    }
    if (raw.startsWith("-")) {
      return { kind: "del", oldNumber: oldNumber++, newNumber: null, text };
    }
    return { kind: "ctx", oldNumber: oldNumber++, newNumber: newNumber++, text };
  });
  return {
    oldStart,
    oldLines: oldNumber - oldStart,
    newStart,
    newLines: newNumber - newStart,
    lines,
  };
}

/** Marked words in double brackets, so a test reads like the page. */
function text(nodes: readonly ElementContent[]): string {
  return nodes
    .map((node) =>
      node.type === "text"
        ? node.value
        : node.type !== "element"
          ? ""
          : node.tagName === "mark"
            ? `[[${text(node.children)}]]`
            : text(node.children),
    )
    .join("");
}

function shape(rows: readonly MdRow[]): string[] {
  const cell = (sign: string) => (item: MdCell) =>
    `${sign}${item.moved ? "~" : ""} ${text(item.source ?? item.nodes).trim()}`;
  return rows.flatMap((row) =>
    row.kind === "context"
      ? [cell(" ")(row.new)]
      : row.kind === "code"
        ? [`code ${row.old.unit.code?.value} => ${row.new.unit.code?.value}`]
        : [...row.old.map(cell("-")), ...row.new.map(cell("+"))],
  );
}

function tags(nodes: readonly ElementContent[]): string[] {
  return nodes.flatMap((node) =>
    node.type === "element" ? [node.tagName, ...tags(node.children)] : [],
  );
}

describe("markdownUnits", () => {
  it("splits a list into the blocks of its items", () => {
    const units = markdownUnits(
      ["# Title", "", "1. one", "2. two", "", "   ```sh", "   run", "   ```", "   - deep"].join(
        "\n",
      ),
    );
    assert.deepEqual(
      units.map((unit) => [unit.start, unit.end, unit.containers.map((c) => c.kind).join(">")]),
      [
        [1, 1, ""],
        [3, 3, "item"],
        [4, 4, "item"],
        [6, 8, "item"],
        [9, 9, "item>item"],
      ],
    );
    const [, one, two, code] = units.map((unit) => unit.containers[0]);
    assert.deepEqual(one, { kind: "item", ordered: true, number: 1, checked: null, first: true });
    assert.equal(two?.kind === "item" && two.number, 2);
    // The code block is in item 2 and does not repeat its number.
    assert.equal(code?.kind === "item" && code.first, false);
  });

  it("keeps front matter as one block and the line numbers after it", () => {
    const units = markdownUnits(["---", "name: a", "---", "", "Text"].join("\n"));
    assert.deepEqual(
      units.map((unit) => [unit.start, unit.end, text(unit.nodes)]),
      [
        [1, 3, "name: a\n"],
        [5, 5, "Text"],
      ],
    );
  });

  it("renders HTML, in a line of text and as a block", () => {
    const units = markdownUnits(
      ["Press <kbd>x</kbd>.", "", '<p align="center"><img src="a.png" alt="A"></p>'].join("\n"),
    );
    assert.deepEqual(
      units.map((unit) => [text(unit.nodes), tags(unit.nodes).join(" ")]),
      [
        ["Press x.", "p kbd"],
        ["", "p img"],
      ],
    );
  });

  it("drops the parts of HTML that run code or leave the page", () => {
    const [unit] = markdownUnits(
      [
        '<div onclick="steal()" style="position:fixed">',
        "<script>steal()</script>",
        '<a href="javascript:steal()">go</a>',
        '<img src="data:image/svg+xml,x" onerror="steal()">',
        '<iframe src="https://example.com"></iframe>',
        "</div>",
      ].join("\n"),
    );
    assert.ok(unit !== undefined);
    const elements = (nodes: readonly ElementContent[]): ElementContent[] =>
      nodes.flatMap((node) => (node.type === "element" ? [node, ...elements(node.children)] : []));
    assert.deepEqual(
      elements(unit.nodes).map((node) => (node.type === "element" ? node : undefined)?.tagName),
      ["div", "a", "img"],
    );
    assert.deepEqual(
      elements(unit.nodes).map((node) => (node.type === "element" ? node.properties : {})),
      [{}, {}, {}],
    );
  });

  it("holds the source of a block that renders as nothing, and flags the block", () => {
    const units = markdownUnits(
      [
        "[ref]: https://example.com",
        "",
        "<!-- a note -->",
        "",
        "<details>",
        "",
        "Text.",
        "",
        "</details>",
      ].join("\n"),
    );
    assert.deepEqual(
      units.map((unit) => [text(unit.nodes), unit.silent === true]),
      [
        ["[ref]: https://example.com", true],
        ["<!-- a note -->", true],
        ["<details>", true],
        ["Text.", false],
        ["</details>", true],
      ],
    );
  });

  it("shows a footnote definition and ties it to its reference by label", () => {
    const units = markdownUnits(
      ["One[^a].", "", "Two[^b].", "", "[^a]: First note.", "[^b]: Second note."].join("\n"),
    );
    assert.deepEqual(
      units.map((unit) => [text(unit.nodes), unit.silent === true]),
      [
        ["Onea.", false],
        ["Twob.", false],
        ["a First note.", false],
        ["b Second note.", false],
      ],
    );
  });

  it("keeps the text, language, and first content line of a code block", () => {
    const units = markdownUnits(
      [
        "```ts",
        "const a = 1;",
        "```",
        "",
        "    plain",
        "",
        "- ```sh",
        "  echo hi",
        "  ```",
        "",
        ">     quoted indented",
      ].join("\n"),
    );
    assert.deepEqual(
      units.map((unit) => unit.code),
      [
        { lang: "ts", value: "const a = 1;", startLine: 2 },
        { lang: null, value: "plain", startLine: 5 },
        { lang: "sh", value: "echo hi", startLine: 8 },
        { lang: null, value: "quoted indented", startLine: 11 },
      ],
    );
  });

  it("records source line spans for each row of a GFM table", () => {
    const units = markdownUnits(
      [
        "# Heading",
        "",
        "| Name | Role |",
        "| --- | --- |",
        "| Alice | Admin |",
        "| Bob | User |",
      ].join("\n"),
    );
    const table = units[1];
    assert.ok(table !== undefined);
    assert.equal(table.start, 3);
    assert.equal(table.end, 6);
    assert.deepEqual(table.tableRows, [
      { start: 3, end: 3 },
      { start: 5, end: 5 },
      { start: 6, end: 6 },
    ]);
  });
});

describe("markdownFileRows", () => {
  it("reads every block of a file as context", () => {
    assert.deepEqual(shape(markdownFileRows("# Title\n\nText.\n\n- item")), [
      "  Title",
      "  Text.",
      "  item",
    ]);
  });
});

describe("markdownRows", () => {
  it("pairs a changed block with its new text and marks the words that differ", () => {
    const rows = markdownRows(
      ["# Title", "", "Run the unit tests first.", "", "Then deploy."].join("\n"),
      ["# Title", "", "Run the unit and e2e tests first.", "", "Then deploy."].join("\n"),
      [
        hunk(1, 1, [
          " # Title",
          " ",
          "-Run the unit tests first.",
          "+Run the unit and e2e tests first.",
          " ",
          " Then deploy.",
        ]),
      ],
    );
    assert.deepEqual(shape(rows), [
      "  Title",
      "- Run the unit tests first.",
      "+ Run the unit [[and e2e]] tests first.",
      "  Then deploy.",
    ]);
  });

  it("shows the whole block when one of its lines changed", () => {
    const rows = markdownRows(["one", "two", "three"].join("\n"), ["one", "three"].join("\n"), [
      hunk(1, 1, [" one", "-two", " three"]),
    ]);
    assert.deepEqual(shape(rows), ["- one\n[[two]]\nthree", "+ one\nthree"]);
  });

  it("puts a removed block where it was, before the block that follows it", () => {
    const rows = markdownRows(
      ["Keep A.", "", "Gone.", "", "Keep B."].join("\n"),
      ["Keep A.", "", "Keep B."].join("\n"),
      [hunk(1, 1, [" Keep A.", " ", "-Gone.", "-", " Keep B."])],
    );
    assert.deepEqual(shape(rows), ["  Keep A.", "- Gone.", "  Keep B."]);
  });

  it("makes one row of two blocks that became one", () => {
    const rows = markdownRows(
      ["First part.", "", "Second part."].join("\n"),
      ["First part.", "Second part."].join("\n"),
      [hunk(1, 1, [" First part.", "-", " Second part."])],
    );
    assert.deepEqual(shape(rows), [
      "- First part.",
      "- Second part.",
      "+ First part.\nSecond part.",
    ]);
  });

  it("leaves a rewritten block without word marks", () => {
    const rows = markdownRows("Alpha beta gamma delta.", "Nothing here is the same now.", [
      hunk(1, 1, ["-Alpha beta gamma delta.", "+Nothing here is the same now."]),
    ]);
    assert.deepEqual(shape(rows), ["- Alpha beta gamma delta.", "+ Nothing here is the same now."]);
  });

  it("reads a code block with a changed line as a line diff of the block", () => {
    const rows = markdownRows(
      ["```sh", "pnpm build", "pnpm test", "```"].join("\n"),
      ["```sh", "pnpm build", "pnpm check", "```"].join("\n"),
      [hunk(1, 1, [" ```sh", " pnpm build", "-pnpm test", "+pnpm check", " ```"])],
    );
    assert.deepEqual(shape(rows), ["code pnpm build\npnpm test => pnpm build\npnpm check"]);
  });

  it("shows the source of a code block when only its fence changed", () => {
    const rows = markdownRows(
      ["```", "run", "```"].join("\n"),
      ["```sh", "run", "```"].join("\n"),
      [hunk(1, 1, ["-```", "+```sh", " run", " ```"])],
    );
    assert.deepEqual(shape(rows), ["- ```\nrun\n```", "+ ```[[sh]]\nrun\n```"]);
  });

  it("keeps a code block out of the word marks of the text around it", () => {
    const rows = markdownRows(
      ["Run it today.", "```", "a b", "```"].join("\n"),
      ["Run it now.", "```", "a today", "```"].join("\n"),
      [
        hunk(1, 1, [
          "-Run it today.",
          "-```",
          "-a b",
          "-```",
          "+Run it now.",
          "+```",
          "+a today",
          "+```",
        ]),
      ],
    );
    assert.deepEqual(shape(rows), [
      "- Run it [[today]].",
      "- a b",
      "+ Run it [[now]].",
      "+ a today",
    ]);
  });

  it("shows the source of a block when only its markup changed", () => {
    const rows = markdownRows("See the [guide](docs/a.md).", "See the [guide](docs/b.md).", [
      hunk(1, 1, ["-See the [guide](docs/a.md).", "+See the [guide](docs/b.md)."]),
    ]);
    assert.deepEqual(shape(rows), [
      "- See the [guide](docs/[[a]].md).",
      "+ See the [guide](docs/[[b]].md).",
    ]);
  });

  it("shows the source of an image whose path changed", () => {
    const rows = markdownRows("![chart](a.png)", "![chart](b.png)", [
      hunk(1, 1, ["-![chart](a.png)", "+![chart](b.png)"]),
    ]);
    assert.deepEqual(shape(rows), ["- ![chart]([[a]].png)", "+ ![chart]([[b]].png)"]);
  });

  it("flags a block git found moved, and keeps it out of the word diff", () => {
    const moved = { path: "a.md", line: 1 };
    const rows = markdownRows(
      ["Moved text.", "", "Stay."].join("\n"),
      ["Stay.", "", "Moved text."].join("\n"),
      [
        {
          ...hunk(1, 1, ["-Moved text.", "-", " Stay.", "+", "+Moved text."]),
          lines: [
            { kind: "del", oldNumber: 1, newNumber: null, text: "Moved text.", moved },
            { kind: "del", oldNumber: 2, newNumber: null, text: "" },
            { kind: "ctx", oldNumber: 3, newNumber: 1, text: "Stay." },
            { kind: "add", oldNumber: null, newNumber: 2, text: "" },
            { kind: "add", oldNumber: null, newNumber: 3, text: "Moved text.", moved },
          ],
        },
      ],
    );
    assert.deepEqual(shape(rows), ["-~ Moved text.", "  Stay.", "+~ Moved text."]);
  });

  it("reads only one side of an added file", () => {
    const rows = markdownRows(undefined, "# New\n\nText.", [hunk(0, 1, ["+# New", "+", "+Text."])]);
    assert.deepEqual(shape(rows), ["+ New", "+ Text."]);
  });

  it("keeps a second hunk in step when lines were added above it", () => {
    const oldLines = ["A", "", "B", "", "x", "", "x", "", "x", "", "C", "", "D"];
    const newLines = ["A", "", "B2", "", "B3", "", "x", "", "x", "", "x", "", "C", "", "D2"];
    const rows = markdownRows(oldLines.join("\n"), newLines.join("\n"), [
      hunk(1, 1, [" A", " ", "-B", "+B2", "+", "+B3", " "]),
      hunk(11, 13, [" C", " ", "-D", "+D2"]),
    ]);
    assert.deepEqual(shape(rows), ["  A", "- B", "+ B2", "+ B3", "  C", "- D", "+ D2"]);
  });

  it("keeps the rendered block beside the source when only markup changed", () => {
    const rows = markdownRows('<img src="a.png" alt="A">', '<img src="a.png" alt="B">', [
      hunk(1, 1, ['-<img src="a.png" alt="A">', '+<img src="a.png" alt="B">']),
    ]);
    const [row] = rows;
    assert.ok(row?.kind === "change");
    assert.deepEqual(tags(row.new[0]?.nodes ?? []), ["img"]);
    assert.equal(text(row.new[0]?.source ?? []), '<img src="a.png" alt="[[B]]">');
  });

  it("shows a changed comment as its source, with no second copy", () => {
    const rows = markdownRows("<!-- old note -->", "<!-- new note -->", [
      hunk(1, 1, ["-<!-- old note -->", "+<!-- new note -->"]),
    ]);
    const [row] = rows;
    assert.ok(row?.kind === "change");
    assert.equal(text(row.new[0]?.nodes ?? []), "<!-- [[new]] note -->");
    assert.equal(row.new[0]?.source, undefined);
  });
});

describe("wordMarks", () => {
  it("joins changes that one kept word separates", () => {
    const marks = wordMarks(["a b c d e f g h"], ["a X c Y e f g h"]);
    assert.deepEqual(marks.new, [[{ from: 2, to: 7 }]]);
  });

  it("keeps a change apart from the next one when more text is kept between them", () => {
    const marks = wordMarks(
      ["Run pnpm eval before you push."],
      ["Run pnpm eval with the smoke tag before you open a PR."],
    );
    assert.deepEqual(marks.new, [
      [
        { from: 14, to: 32 },
        { from: 44, to: 53 },
      ],
    ]);
  });

  it("does not count a match of punctuation as kept text", () => {
    const marks = wordMarks(["Keep the old (a), (b) list."], ["Keep the old (c), (d) list."]);
    assert.deepEqual(marks.new, [[{ from: 14, to: 20 }]]);
  });

  it("marks a long text with nothing in common without a time limit", () => {
    const words = (prefix: string) =>
      Array.from({ length: 4000 }, (_, i) => `${prefix}${i % 900}`).join(" ");
    assert.deepEqual(wordMarks([words("a")], [words("b")]), { old: [[]], new: [[]] });
  });

  it("compares the blocks of a row as one text", () => {
    const marks = wordMarks(["gone one two", "stay here now ok"], ["stay here then ok"]);
    assert.deepEqual(marks.old, [[], [{ from: 10, to: 13 }]]);
    assert.deepEqual(marks.new, [[{ from: 10, to: 14 }]]);
  });
});

describe("markNodes", () => {
  it("does not mark the white space between elements", () => {
    const cell = (value: string): ElementContent => ({
      type: "element",
      tagName: "td",
      properties: {},
      children: [{ type: "text", value }],
    });
    const marked = markNodes(
      [cell("ab"), { type: "text", value: "\n" }, cell("cd")],
      [{ from: 1, to: 4 }],
    );
    assert.equal(text(marked), "a[[b]]\n[[c]]d");
  });
});

describe("a patch that shows part of the file", () => {
  const source = ["One.", "", "Two.", "", "Three.", "", "Four."].join("\n");
  const rows = markdownRows(source, source.replace("Four.", "Four!"), [
    hunk(1, 1, [" One.", " ", " Two.", " ", " Three.", " ", "-Four.", "+Four!"]),
  ]);

  it("shows the rows on the lines of its hunks", () => {
    const spans = patchSpans(
      "--- a/a.md\n+++ b/a.md\n@@ -5,3 +5,3 @@\n Three.\n \n-Four.\n+Four!\n",
    );
    assert.deepEqual(shape(rowsInSpans(rows, spans)), ["  Three.", "- Four[[.]]", "+ Four[[!]]"]);
  });

  it("knows a patch of context lines from a patch with a change", () => {
    assert.equal(patchChanges("--- a/a.md\n+++ b/a.md\n@@ -1,2 +1,2 @@\n One.\n \n"), false);
    assert.equal(patchChanges("--- a/a.md\n+++ b/a.md\n@@ -7 +7 @@\n-Four.\n+Four!\n"), true);
  });

  it("names the lines between rows that are not next to each other", () => {
    const [one, , three] = rows;
    assert.ok(one !== undefined && three !== undefined);
    assert.deepEqual(rowGap(one, three), { from: 2, to: 4 });
    assert.equal(rowGap(one, rows[1] ?? one), undefined);
  });

  it("hangs a pin on the block of its line, and only inside the patch", () => {
    const spans = patchSpans("@@ -5,3 +5,3 @@\n");
    const shown = rowsInSpans(rows, spans);
    const note = (line: number) => ({
      path: "a.md",
      side: "new" as const,
      line,
      body: "",
      letter: "A",
    });
    const pins = cellPins(shown, spans, { notes: [note(7), note(6), note(1)] });
    const three = shown[0]?.kind === "context" ? shown[0].new : undefined;
    const four = shown[1]?.kind === "change" ? shown[1].new[0] : undefined;
    assert.ok(three !== undefined && four !== undefined);
    // Line 6 is blank: its pin hangs on the block above. Line 1 is outside the patch.
    assert.deepEqual(
      pins.get(three)?.notes.map((item) => item.line),
      [6],
    );
    assert.deepEqual(
      pins.get(four)?.notes.map((item) => item.line),
      [7],
    );
  });

  it("keeps a pin on a multi-line block whose tail is sliced off by a focus cut", () => {
    const wrapped = ["Line one", "line two", "line three", "line four", "", "After."].join("\n");
    const wrappedRows = markdownRows(wrapped, wrapped.replace("After.", "After!"), [
      hunk(1, 1, [
        " Line one",
        " line two",
        " line three",
        " line four",
        " ",
        "-After.",
        "+After!",
      ]),
    ]);
    // Focus cut shows lines 1..2, which still renders the whole 1..4 paragraph.
    const cutSpans = patchSpans("@@ -1,2 +1,2 @@\n");
    const cutRows = rowsInSpans(wrappedRows, cutSpans);
    const comment = {
      id: "1",
      target: { kind: "lines" as const, path: "a.md", side: "new" as const, start: 1, end: 4 },
      body: "Wrap differently.",
    };
    const pins = cellPins(cutRows, cutSpans, { yours: [comment] });
    const first = cutRows[0]?.kind === "context" ? cutRows[0].new : undefined;
    assert.ok(first !== undefined);
    assert.deepEqual(
      pins.get(first)?.yours.map((c) => c.id),
      ["1"],
    );
  });

  it("does not duplicate user comments across two focus cuts or leak hidden-line notes onto a cut block", () => {
    const wrapped = ["Line 1", "Line 2", "Line 3", "Line 4", "Line 5", "Line 6"].join("\n");
    const wrappedRows = markdownRows(wrapped, wrapped.replace("Line 2", "Line 2!"), [
      hunk(1, 1, [" Line 1", "-Line 2", "+Line 2!", " Line 3", " Line 4", " Line 5", " Line 6"]),
    ]);
    const cut1 = patchSpans("@@ -1,2 +1,2 @@\n");
    const cut2 = patchSpans("@@ -4,2 +4,2 @@\n");
    const allSpans = [...cut1, ...cut2];
    const shown1 = rowsInSpans(wrappedRows, cut1);
    const shown2 = rowsInSpans(wrappedRows, cut2);
    const hiddenNote = {
      path: "a.md",
      side: "new" as const,
      line: 3,
      body: "Hidden line note",
      letter: "A",
    };
    const commentOn5 = {
      id: "c5",
      target: { kind: "lines" as const, path: "a.md", side: "new" as const, start: 1, end: 5 },
      body: "Ends in cut 2.",
    };
    const pins1 = cellPins(shown1, cut1, { notes: [hiddenNote], yours: [commentOn5] }, allSpans);
    const pins2 = cellPins(shown2, cut2, { notes: [hiddenNote], yours: [commentOn5] }, allSpans);
    const cell1 = shown1[0]?.kind === "change" ? shown1[0].new[0] : undefined;
    const cell2 = shown2[0]?.kind === "change" ? shown2[0].new[0] : undefined;
    assert.ok(cell1 !== undefined && cell2 !== undefined);
    // Cut 1 must not show the hidden-line note or duplicate the comment owned by cut 2.
    assert.equal(pins1.get(cell1), undefined);
    assert.deepEqual(
      pins2.get(cell2)?.yours.map((c) => c.id),
      ["c5"],
    );
    assert.deepEqual(pins2.get(cell2)?.notes, []);

    // Even when `end` (line 6) is hidden in both cuts, only the last overlapping cut owns it.
    const commentOn6 = {
      id: "c6",
      target: { kind: "lines" as const, path: "a.md", side: "new" as const, start: 1, end: 6 },
      body: "Hidden in both cuts.",
    };
    const hiddenPins1 = cellPins(shown1, cut1, { yours: [commentOn6] }, allSpans);
    const hiddenPins2 = cellPins(shown2, cut2, { yours: [commentOn6] }, allSpans);
    assert.equal(hiddenPins1.get(cell1), undefined);
    assert.deepEqual(
      hiddenPins2.get(cell2)?.yours.map((c) => c.id),
      ["c6"],
    );
  });
});

describe("rendered markdown comment helpers", () => {
  it("builds targets with renamed oldPath and Shift+click range extension on the same side", () => {
    const file = { path: "docs/new.md", oldPath: "docs/old.md" };
    const first = markdownLineTarget(file, "new", 5, 5);
    assert.deepEqual(first, { kind: "lines", path: "docs/new.md", side: "new", start: 5, end: 5 });

    // Extending forward or backward on the same side spans both targets.
    assert.deepEqual(markdownLineTarget(file, "new", 8, 10, first), {
      kind: "lines",
      path: "docs/new.md",
      side: "new",
      start: 5,
      end: 10,
    });
    assert.deepEqual(markdownLineTarget(file, "new", 2, 3, first), {
      kind: "lines",
      path: "docs/new.md",
      side: "new",
      start: 2,
      end: 5,
    });

    // Extending across sides starts fresh on the clicked side and uses oldPath for base.
    const oldTarget = markdownLineTarget(file, "old", 3, 4, first);
    assert.deepEqual(oldTarget, {
      kind: "lines",
      path: "docs/old.md",
      side: "old",
      start: 3,
      end: 4,
    });
    assert.equal(rangeOverlapsDraft(oldTarget, "old", 4, 6), true);
    assert.equal(rangeOverlapsDraft(oldTarget, "new", 3, 4), false);
  });

  it("maps table row pins including delimiter-row pins and shifted unified context rows", () => {
    const newRows = [
      { start: 10, end: 10 },
      { start: 12, end: 12 },
      { start: 13, end: 13 },
    ];
    const oldRows = [
      { start: 3, end: 3 },
      { start: 5, end: 5 },
      { start: 6, end: 6 },
    ];
    assert.equal(tableRowIndexForLine(newRows, 10), 0);
    // Delimiter row (line 11) attaches to the header row above it.
    assert.equal(tableRowIndexForLine(newRows, 11), 0);
    assert.equal(tableRowIndexForLine(newRows, 12), 1);
    assert.equal(tableRowIndexForLine(newRows, 14), 2);

    const distributed = tableRowPins(
      newRows,
      {
        notes: [],
        comments: [],
        yours: [
          {
            id: "delim",
            target: { kind: "lines", path: "a.md", side: "new", start: 11, end: 11 },
            body: "Alignment.",
          },
          {
            id: "row2-old",
            target: { kind: "lines", path: "a.md", side: "old", start: 5, end: 5 },
            body: "Old row.",
          },
          {
            id: "row3-new",
            target: { kind: "lines", path: "a.md", side: "new", start: 13, end: 13 },
            body: "New row.",
          },
        ],
      },
      oldRows,
    );
    assert.deepEqual(
      distributed.map((entry) => entry.yours.map((c) => c.id)),
      [["delim"], ["row2-old"], ["row3-new"]],
    );
    assert.equal(
      tableDraftRowIndex(
        newRows,
        "new",
        { kind: "lines", path: "a.md", side: "new", start: 2, end: 12 },
        10,
        13,
      ),
      1,
    );
    assert.equal(
      tableDraftRowIndex(
        newRows,
        "new",
        { kind: "lines", path: "a.md", side: "old", start: 12, end: 12 },
        10,
        13,
      ),
      undefined,
    );
  });

  it("partitions code block pins between inner code lines and fence overflow lines", () => {
    const code = { lang: "ts", value: "const a = 1;\nconst b = 2;", startLine: 11 };
    assert.deepEqual(codeLineSpan(code, 13), { start: 11, end: 12 });
    assert.equal(codeLineSpan({ lang: "ts", value: "", startLine: 2 }, 2), undefined);

    const partitioned = partitionCodePins({
      code,
      unitEnd: 13,
      side: "new",
      contextOldCode: { lang: "ts", value: "const a = 1;\nconst b = 2;", startLine: 5 },
      contextOldUnitEnd: 7,
      pins: {
        notes: [{ path: "a.md", side: "new", line: 10, body: "Fence note", letter: "A" }],
        comments: [],
        yours: [
          {
            id: "inner-new",
            target: { kind: "lines", path: "a.md", side: "new", start: 12, end: 12 },
            body: "Inner new.",
          },
          {
            id: "inner-old",
            target: { kind: "lines", path: "a.md", side: "old", start: 5, end: 5 },
            body: "Shifted old.",
          },
          {
            id: "closing-fence",
            target: { kind: "lines", path: "a.md", side: "new", start: 13, end: 13 },
            body: "Closing fence.",
          },
        ],
      },
    });
    assert.deepEqual(
      partitioned.inside.yours.map((p) => [p.item.id, p.side, p.line]),
      [
        ["inner-new", "new", 12],
        ["inner-old", "new", 11],
      ],
    );
    assert.deepEqual(
      partitioned.outside.notes.map((n) => n.line),
      [10],
    );
    assert.deepEqual(
      partitioned.outside.yours.map((c) => c.id),
      ["closing-fence"],
    );
  });
});
