import type { PartialDraftTarget } from "../schema/review.ts";
import type { HunkIndex, ReviewSize, ReviewSource } from "../schema/types.ts";

export const DRAFT_TITLE = "Untitled" as const;
export const DRAFT_SUMMARY = "Fill this review." as const;
export const DRAFT_GROUP_STUB = "Fill this group." as const;
export const DRAFT_WHY_PREFIX = "Draft:" as const;

export const DRAFT_PREGROUP_WHY = {
  change: `${DRAFT_WHY_PREFIX} the change minus repeats and mechanical files. Split by concern.`,
  mirror: (root: string) =>
    `${DRAFT_WHY_PREFIX} the same change as in ${root}. Read one, skip the rest.`,
  mechanical: `${DRAFT_WHY_PREFIX} renames, copies, moves, or generated output. Say what the reader can skip.`,
} as const;

export const draftUpdateWhy = (since: string) =>
  `${DRAFT_WHY_PREFIX} hunks new since ${since}. Move each into its group, or give it a group.`;

function templatePattern(render: (placeholder: string) => string): RegExp {
  const escaped = render("__PH__").replaceAll(/[.*+?^${}()|[\]\\]/g, "\\$&");
  return new RegExp(`^${escaped.replace("__PH__", ".+")}$`);
}

const MIRROR_WHY_RE = templatePattern(DRAFT_PREGROUP_WHY.mirror);
const UPDATE_WHY_RE = templatePattern(draftUpdateWhy);

function isDraftPregroupWhy(why: string): boolean {
  return (
    why === DRAFT_PREGROUP_WHY.change ||
    why === DRAFT_PREGROUP_WHY.mechanical ||
    MIRROR_WHY_RE.test(why) ||
    UPDATE_WHY_RE.test(why)
  );
}

/** Rejects leftover draft stub prose and empty group summaries in `validate`. */
export function draftStubErrors(doc: PartialDraftTarget): string[] {
  const lines: string[] = [];

  if (doc.title?.trim() === DRAFT_TITLE) {
    lines.push(`  title still has draft placeholder "${DRAFT_TITLE}"`);
  }
  if (doc.summary?.trim() === DRAFT_SUMMARY) {
    lines.push(`  summary still has draft placeholder "${DRAFT_SUMMARY}"`);
  }

  for (const group of doc.groups) {
    const summary = group.summary?.trim();
    if (summary === "") {
      lines.push(`  group "${group.id}" summary is empty`);
    } else if (summary === DRAFT_GROUP_STUB) {
      lines.push(`  group "${group.id}" summary still has draft placeholder "${DRAFT_GROUP_STUB}"`);
    }

    const why = group.why?.trim();
    if (why === DRAFT_GROUP_STUB) {
      lines.push(`  group "${group.id}" why still has draft placeholder "${DRAFT_GROUP_STUB}"`);
    } else if (why && isDraftPregroupWhy(why)) {
      lines.push(`  group "${group.id}" why still has "${DRAFT_WHY_PREFIX}" draft stub`);
    }
  }

  if (lines.length === 0) return [];
  return [
    `draft: ${lines.length} unfilled draft field(s). Replace stub prose before validating:\n${lines.join("\n")}`,
  ];
}

export type SkeletonDocument = {
  version: 1;
  source: ReviewSource;
  size: "small";
  title: string;
  summary: string;
  groups: [
    {
      id: "ungrouped";
      title: "Ungrouped";
      why: string;
      summary: string;
      suggestedOrder: number;
      hunkRefs: string[];
    },
  ];
};

/** One path per changed file. A path covers every live hunk of that file. */
export const skeletonPaths = (index: HunkIndex) => [
  ...new Set(index.hunks.map((hunk) => hunk.path)),
];

/** Covering skeleton: one path per file, stub prose the skill must fill. */
export const skeletonDocument = (index: HunkIndex): SkeletonDocument => ({
  version: 1,
  source: index.source,
  size: "small",
  title: DRAFT_TITLE,
  summary: DRAFT_SUMMARY,
  groups: [
    {
      id: "ungrouped",
      title: "Ungrouped",
      why: DRAFT_GROUP_STUB,
      summary: "",
      suggestedOrder: 0,
      hunkRefs: skeletonPaths(index),
    },
  ],
});

export type SizeGuess = { size: ReviewSize; reason: string };

const SMALL_FLOOR = 20;
/** Smallest reviewable line count of each size, past trivial. */
const SIZE_BANDS = [
  ["very-large", 2000],
  ["large", 550],
  ["medium", 200],
  ["small", SMALL_FLOOR],
] as const satisfies readonly (readonly [ReviewSize, number])[];

const formatCount = (count: number) => count.toLocaleString("en-US");

/**
 * A starting point for the review burden, from the lines a reviewer reads (`show --batch`):
 * renames, moves, generated output, lockfiles, and repeats of the same change do not count.
 */
export function guessSize(changedLines: number): SizeGuess {
  const index = SIZE_BANDS.findIndex(([, floor]) => changedLines >= floor);
  const band = SIZE_BANDS[index];
  if (!band) {
    return { size: "trivial", reason: `under ${formatCount(SMALL_FLOOR)} reviewable lines` };
  }

  const above = SIZE_BANDS[index - 1];
  const reason = above
    ? `${formatCount(band[1])}-${formatCount(above[1] - 1)} reviewable lines`
    : `${formatCount(band[1])}+ reviewable lines`;
  return { size: band[0], reason };
}
