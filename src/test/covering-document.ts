import { writeFile } from "node:fs/promises";
import { toHunkRef } from "../git/diff.ts";
import { hunkKey, isLocatedHunkRef, refCoversPath } from "../schema/identity.ts";
import { reviewFileBody } from "../review/write.ts";
import { EXAMPLE_IMAGES } from "./example-repo.ts";
import type { HunkIndex, HunkRef, ReviewDocument, ReviewGroup } from "../schema/types.ts";

export const MIXED_PART_APP = "App name";
export const MIXED_PART_LIB = "Helpers and Id";
export const MIXED_PART_DOCS = "README";
export const MIXED_GROUP_APP = "app";
export const MIXED_GROUP_APP_TEST = "app-test";
export const MIXED_GROUP_HELPERS = "helpers";
export const MIXED_GROUP_TYPES = "types";
export const MIXED_GROUP_DOCS = "docs";
export const MIXED_GROUP_RELOCATIONS = "relocations";
export const MIXED_GROUP_MOVE = "move-block";
export const MIXED_GROUP_LEGACY = "legacy";
export const MIXED_GROUP_GUIDE = "guide";
export const MIXED_GROUP_IMAGES = "images";

export function coveringDocument(index: HunkIndex): ReviewDocument {
  return {
    version: 1,
    source: index.source,
    size: "small",
    title: "All changes",
    summary: "Every hunk in the range.",
    groups: [
      {
        id: "all",
        title: "All changes",
        why: "Covers every hunk in the range.",
        summary: "Every hunk in the range.",
        suggestedOrder: 0,
        hunkRefs: index.hunks.map(toHunkRef),
      },
    ],
  };
}

export function mixedCoveringDocument(index: HunkIndex): ReviewDocument {
  const app = hunksAt(index, "src/app.ts");
  const appTest = hunksAt(index, "src/app.test.ts");
  const helpers = hunksAt(index, "src/helpers.ts");
  const types = hunksAt(index, "src/types.ts");
  const docs = hunksAt(index, "README.md");
  const keep = hunksAt(index, "lib/keep.ts");
  const copy = hunksAt(index, "src/beta.copy.ts");
  const alpha = hunksAt(index, "src/alpha.ts");
  const beta = hunksAt(index, "src/beta.ts");
  const legacy = hunksAt(index, "src/legacy.ts");
  const guide = hunksAt(index, "docs/guide.md");
  const images = Object.keys(EXAMPLE_IMAGES).flatMap((path) => hunksAt(index, path));
  const groups: ReviewGroup[] = [
    {
      id: MIXED_GROUP_APP,
      title: "App export",
      why: "[#1](source:s1) asks for the app export to be beta.",
      summary: "`src/app.ts` changes `name` from alpha to beta and updates the end marker.",
      part: MIXED_PART_APP,
      sources: ["s1"],
      attention: {
        kind: "contract",
        note: "The `name` export in `src/app.ts` is now `beta`, and `start()` returns it. A caller that compares against `alpha` now gets a different value.",
      },
      questions: [
        "Why does `name` change in place instead of adding a new export next to `alpha`?",
        "Why does the end marker change in the same commit as `name`?",
      ],
      focus: [
        {
          path: "src/app.ts",
          side: "new",
          start: 1,
          end: 4,
          caption: "`start()` returns the renamed `name` export.",
        },
      ],
      notes: [
        {
          path: "src/app.ts",
          side: "new",
          line: 1,
          body: "`beta` is the value [#1](source:s1) asks for.",
        },
        {
          path: "src/app.ts",
          side: "new",
          line: 5,
          body: "Only `unusedMarker()` reads `marker`, and nothing calls it.",
        },
        {
          path: "src/app.ts",
          side: "new",
          line: 100,
          body: "The `-end` suffix stays; only the prefix follows `name`.",
        },
      ],
      suggestedOrder: 0,
      hunkRefs: app,
    },
    {
      id: MIXED_GROUP_APP_TEST,
      title: "App name test",
      why: "The new name needs a test that fails on the old export.",
      summary: "`src/app.test.ts` asserts that `name` is `beta`.",
      part: MIXED_PART_APP,
      dependsOn: [MIXED_GROUP_APP],
      focus: [
        {
          path: "src/app.test.ts",
          side: "new",
          start: 3,
          end: 5,
          caption: "The test fails when `name` is not `beta`.",
        },
      ],
      suggestedOrder: 1,
      hunkRefs: appTest,
    },
    {
      id: MIXED_GROUP_HELPERS,
      title: "Helpers rename",
      why: "The util module is renamed. That is its own concern in this story.",
      summary: "`src/util.ts` becomes `src/helpers.ts` and the label string matches.",
      part: MIXED_PART_LIB,
      sources: ["s2"],
      suggestedOrder: 2,
      hunkRefs: helpers,
    },
    {
      id: MIXED_GROUP_TYPES,
      title: "Widen Id",
      why: "The same commit widens `Id`. That change is read with the helpers rename.",
      summary: "`src/types.ts` changes `Id` from `string` to `string | number`.",
      part: MIXED_PART_LIB,
      sources: ["s2"],
      attention: {
        kind: "risk",
        note: "`Id` is now `string | number`. A caller that stores only strings still type-checks, so a number can reach code that expects a string. Decide whether that risk is accepted.",
      },
      suggestedOrder: 3,
      hunkRefs: types,
    },
    {
      id: MIXED_GROUP_DOCS,
      title: "README wording",
      why: "The README is independent documentation and could have been its own pull request.",
      summary: "The README describes the head tree.",
      part: MIXED_PART_DOCS,
      sources: ["s3"],
      suggestedOrder: 4,
      hunkRefs: docs,
    },
    {
      id: MIXED_GROUP_RELOCATIONS,
      title: "File move and copy",
      why: "Git reports a pure move and a pure copy. Those paths are their own concern.",
      summary:
        "`src/keep.ts` moves to `lib/keep.ts`. `src/beta.copy.ts` is a copy of `src/beta.ts`.",
      part: MIXED_PART_LIB,
      suggestedOrder: 5,
      hunkRefs: [...keep, ...copy],
    },
    {
      id: MIXED_GROUP_MOVE,
      title: "Moved block",
      why: "The same block leaves `src/alpha.ts` and shows up in `src/beta.ts`.",
      summary: "`movedBlock` leaves `src/alpha.ts` and is added in `src/beta.ts`.",
      fileNotes: {
        "src/alpha.ts": "The block leaves; nothing else changes here.",
        "src/beta.ts": "The same block lands at the end of the file.",
      },
      part: MIXED_PART_LIB,
      suggestedOrder: 6,
      hunkRefs: [...alpha, ...beta],
    },
    {
      id: MIXED_GROUP_LEGACY,
      title: "Remove legacy",
      why: "Nothing imports `src/legacy.ts` any more.",
      summary: "`src/legacy.ts` is deleted.",
      part: MIXED_PART_LIB,
      focus: [
        {
          path: "src/legacy.ts",
          side: "old",
          start: 1,
          end: 2,
          caption: "Both exports go with the file.",
        },
      ],
      suggestedOrder: 7,
      hunkRefs: legacy,
    },
    {
      id: MIXED_GROUP_GUIDE,
      title: "Guide",
      why: "The guide explains the beta name and shows the new screenshot.",
      summary: "`docs/guide.md` adds a folded note and two images.",
      part: MIXED_PART_DOCS,
      sources: ["s1"],
      suggestedOrder: 8,
      hunkRefs: guide,
    },
    {
      id: MIXED_GROUP_IMAGES,
      title: "Screenshots",
      why: "The screenshots change size, which the guide shows.",
      summary: "One screenshot grows taller, one wider, and one smaller.",
      fileNotes: {
        "images/taller.png": "Twice as tall; the width stays.",
        "images/wider.png": "Twice as wide; the height stays.",
        "images/smaller.png": "Half the size in both directions.",
      },
      part: MIXED_PART_DOCS,
      suggestedOrder: 9,
      hunkRefs: images,
    },
  ];
  const document: ReviewDocument = {
    version: 1,
    source: index.source,
    size: "small",
    title: "Rename the app, move helpers, and update the README",
    summary:
      "The app export changes from alpha to beta with a matching test. The util module becomes helpers and Id widens. The README text is updated.",
    parts: [
      {
        name: MIXED_PART_APP,
        summary: "The app export changes from alpha to beta, and a test checks the new name.",
      },
      {
        name: MIXED_PART_LIB,
        summary: "`util.ts` becomes `helpers.ts`, `keep.ts` moves, and `Id` accepts number.",
      },
      {
        name: MIXED_PART_DOCS,
        summary: "The README describes the head tree.",
      },
    ],
    sources: [
      {
        id: "s1",
        kind: "ticket",
        label: "#1",
        title: "Rename the example app",
        url: "https://example.com/issues/1",
        gist: "The app export should be beta, and a CHANGELOG should record it.",
        part: MIXED_PART_APP,
      },
      {
        id: "s2",
        kind: "commit",
        label: "Split app hunks, rename util, widen Id",
        gist: "Head commit also renames util and widens Id.",
        part: MIXED_PART_LIB,
      },
      {
        id: "s3",
        kind: "pr-comment",
        label: "reviewer on README",
        author: "reviewer",
        body: "Does the README mention the helpers rename?",
        part: MIXED_PART_DOCS,
      },
    ],
    lookFor: [
      "[#1](source:s1) also asks for a CHANGELOG entry. No hunk touches CHANGELOG.",
      "[#1](source:s1) wants the new name visible to callers. The pad constants in `src/app.ts` keep their old numbers.",
    ],
    groups,
  };
  assertFullCoverage(index, document);
  return document;
}

export async function writeCoveringDocument(
  dataPath: string,
  index: HunkIndex,
): Promise<ReviewDocument> {
  return writeReview(dataPath, coveringDocument(index));
}

export async function writeMixedCoveringDocument(
  dataPath: string,
  index: HunkIndex,
): Promise<ReviewDocument> {
  return writeReview(dataPath, mixedCoveringDocument(index));
}

export { reviewFileBody };

async function writeReview(dataPath: string, document: ReviewDocument): Promise<ReviewDocument> {
  await writeFile(dataPath, reviewFileBody(document));
  return document;
}

function hunksAt(index: HunkIndex, path: string): HunkRef[] {
  const hunks = index.hunks.filter((hunk) => hunk.path === path).map(toHunkRef);
  if (hunks.length === 0) {
    throw new Error(`example fixture has no hunks at ${path}`);
  }
  return hunks;
}

function assertFullCoverage(index: HunkIndex, document: ReviewDocument): void {
  const assigned = new Set<string>();
  for (const ref of document.groups.flatMap((group) => group.hunkRefs)) {
    if (!isLocatedHunkRef(ref)) {
      for (const hunk of index.hunks) {
        if (refCoversPath(ref, hunk.path)) {
          assigned.add(hunkKey(hunk));
        }
      }
      continue;
    }
    assigned.add(hunkKey(ref));
  }
  const missed = index.hunks.filter((hunk) => !assigned.has(hunkKey(hunk)));
  if (missed.length > 0) {
    throw new Error(`mixed covering document missed ${missed.map((hunk) => hunk.path).join(", ")}`);
  }
}
