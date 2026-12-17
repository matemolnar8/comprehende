export type CatalogueCategory = "layout" | "feedback" | "controls" | "diff";
export type CatalogueEntry = {
  id: string;
  name: string;
  category: CatalogueCategory;
  sourcePath: string;
  summary: string;
  whenToUse: readonly string[];
  whenNotToUse: readonly string[];
};

function defineEntry<const Id extends string>(
  id: Id,
  name: string,
  category: CatalogueCategory,
  file: string,
  summary: string,
  whenToUse: readonly string[],
  whenNotToUse: readonly string[],
) {
  return {
    id,
    name,
    category,
    sourcePath: `src/ui/components/${file}`,
    summary,
    whenToUse,
    whenNotToUse,
  };
}

export const CATALOGUE_ENTRIES = [
  defineEntry(
    "brief",
    "Brief & BriefField",
    "layout",
    "GroupBrief.tsx",
    "Header + labeled section framing for Overview, Group, and bucket briefs.",
    [
      "Top-level prose columns on Overview, Group, Lockfiles, or Unassigned pages.",
      "Labeled prose sections (Why, What, Groups, Sources) with optional actions.",
    ],
    [
      "Do not hand-build ad-hoc h1/h2 + kicker stacks.",
      "Do not place full-width diff cards inside Brief.",
    ],
  ),
  defineEntry(
    "disclosure-toggle",
    "DisclosureToggle",
    "controls",
    "Kicker.tsx",
    "Rotating chevron CollapsibleTrigger with optional count badge.",
    ["Collapsed-by-default lists such as Sources or the comment prompt preview."],
    [
      "Do not stretch across an empty gap owned by another handler.",
      "Do not use for mutually exclusive modes; use Segmented.",
    ],
  ),
  defineEntry(
    "attention",
    "AttentionAlert, AttentionMark & AttentionToggle",
    "feedback",
    "Attention.tsx",
    "Amber judgment-call callout (contract, tradeoff, product, risk), sidebar mark, and preview toggle.",
    ["Surfacing a group's single `attention` judgment call across Overview, Sidebar, and Group."],
    [
      "Never use for bugs, lint nits, or generic info banners.",
      "Do not shrink phone tap targets below 44px.",
    ],
  ),
  defineEntry(
    "segmented",
    "Segmented",
    "controls",
    "ui/segmented.tsx",
    "Compact mutually exclusive pill group (Unified/Split, File/Blame, Full/Comments).",
    ["Two or three always-visible mutually exclusive view modes."],
    ["Do not use for 4+ choices; use DropdownMenu.", "Move into Display menu when tight at 900px."],
  ),
  defineEntry(
    "ask-agent",
    "AskAgent",
    "controls",
    "AskAgent.tsx",
    "Outlined split button that copies or deep-links a scoped prompt into any coding agent.",
    ["Handing off Overview, Group, Question, or Comments context without vendor lock-in."],
    ["Do not use a filled primary button or hardcode one agent."],
  ),
  defineEntry(
    "badge",
    "Badge",
    "feedback",
    "ui/badge.tsx",
    "Compact state/count chip (`neutral`, `new`, `changed`, `ref`, `outline`).",
    ["Small counts, state chips with colored dots, or inline note letters."],
    ["Do not use Badge as a clickable button."],
  ),
  defineEntry(
    "tooltip",
    "Tooltip",
    "feedback",
    "ui/tooltip.tsx",
    "Floating Radix tooltip with arrow caret and optional `<Kbd>` shortcut hint.",
    ["Short clarifications, keyboard hints, and icon-only button labels."],
    ["Do not hide essential phone text or put links/forms inside a Tooltip."],
  ),
  defineEntry(
    "sheet",
    "Sheet",
    "layout",
    "ui/sheet.tsx",
    "Slide-over Radix dialog drawer with backdrop overlay, border, and shadow.",
    ["Review-wide secondary workspaces (Your comments, mobile Groups drawer)."],
    ["Do not open a Sheet for inline previews that belong beside the item."],
  ),
  defineEntry(
    "hash-link",
    "HashLink",
    "controls",
    "HashLink.tsx",
    "Client-side hash router anchor that preserves middle-click / Cmd-click new-tab behavior.",
    ["Every in-app link; use `hashLinkText` only on inline text links."],
    ["Never nest `<button>` inside HashLink."],
  ),
  defineEntry(
    "diff-stat",
    "DiffStat",
    "diff",
    "DiffStat.tsx",
    "Tabular monospace `−removed +added` line counts that omit zero sides.",
    ["File headers, Overview bucket totals, and Overview group rows."],
    ["Do not show raw line deltas for lockfile churn or format `−0`/`+0`."],
  ),
  defineEntry(
    "moved-chip",
    "MovedChip",
    "diff",
    "MovedChip.tsx",
    "Slate-accented provenance banner above moved code blocks pointing at the peer path.",
    ["Directly above hunks or slices matching live git `--color-moved` provenance."],
    ["Do not use for generic file notes or whole-file renames."],
  ),
  defineEntry(
    "viewed-toggle",
    "ViewedToggle & GroupViewedToggle",
    "controls",
    "ViewedToggle.tsx",
    "Accessible checkbox toggles for marking a file or group viewed, synced to session progress.",
    ["Per-file header, Group brief header, and skippable Overview rows (`compact`)."],
    ["Do not hide the label on phones or shrink tap targets below 44px."],
  ),
] as const satisfies readonly CatalogueEntry[];

export type CatalogueEntryId = (typeof CATALOGUE_ENTRIES)[number]["id"];
