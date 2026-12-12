import type { PartialDraftTarget } from "../schema/parse.ts";

export const DRAFT_TITLE = "Untitled" as const;
export const DRAFT_SUMMARY = "Fill this review." as const;
export const DRAFT_GROUP_STUB = "Fill this group." as const;
export const DRAFT_WHY_PREFIX = "Draft:" as const;

export const DRAFT_PREGROUP_WHY = {
  change: `${DRAFT_WHY_PREFIX} the change minus repeats and mechanical files. Split by concern.`,
  mirror: (root: string): string =>
    `${DRAFT_WHY_PREFIX} the same change as in ${root}. Read one, skip the rest.`,
  mechanical: `${DRAFT_WHY_PREFIX} renames, copies, moves, or generated output. Say what the reader can skip.`,
} as const;

export function draftUpdateWhy(since: string): string {
  return `${DRAFT_WHY_PREFIX} hunks new since ${since}. Move each into its group, or give it a group.`;
}

function escapeRegExp(value: string): string {
  return value.replaceAll(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function templateRegex(template: (value: string) => string): RegExp {
  const token = "__COMPREHENDE_PLACEHOLDER__";
  return new RegExp(`^${escapeRegExp(template(token)).replace(token, ".+")}$`);
}

const DRAFT_MIRROR_WHY_RE = templateRegex(DRAFT_PREGROUP_WHY.mirror);
const DRAFT_UPDATE_WHY_RE = templateRegex(draftUpdateWhy);

function isDraftWhyStub(why: string): boolean {
  return (
    why === DRAFT_PREGROUP_WHY.change ||
    why === DRAFT_PREGROUP_WHY.mechanical ||
    DRAFT_MIRROR_WHY_RE.test(why) ||
    DRAFT_UPDATE_WHY_RE.test(why)
  );
}

/** Rejects leftover draft stub prose and empty group summaries in `validate`. */
export function draftStubErrors(document: PartialDraftTarget): string[] {
  const lines: string[] = [];
  if (document.title !== undefined && document.title.trim() === DRAFT_TITLE) {
    lines.push(`  title still has draft placeholder "${DRAFT_TITLE}"`);
  }
  if (document.summary !== undefined && document.summary.trim() === DRAFT_SUMMARY) {
    lines.push(`  summary still has draft placeholder "${DRAFT_SUMMARY}"`);
  }
  for (const group of document.groups) {
    if (group.summary !== undefined) {
      const summary = group.summary.trim();
      if (summary === "") {
        lines.push(`  group "${group.id}" summary is empty`);
      } else if (summary === DRAFT_GROUP_STUB) {
        lines.push(
          `  group "${group.id}" summary still has draft placeholder "${DRAFT_GROUP_STUB}"`,
        );
      }
    }
    if (group.why !== undefined) {
      const why = group.why.trim();
      if (why === DRAFT_GROUP_STUB) {
        lines.push(`  group "${group.id}" why still has draft placeholder "${DRAFT_GROUP_STUB}"`);
      } else if (isDraftWhyStub(why)) {
        lines.push(`  group "${group.id}" why still has "${DRAFT_WHY_PREFIX}" draft stub`);
      }
    }
  }
  if (lines.length === 0) {
    return [];
  }
  return [
    `draft: ${lines.length} unfilled draft field(s). Replace stub prose before validating:\n${lines.join("\n")}`,
  ];
}
