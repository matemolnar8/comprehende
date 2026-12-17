/**
 * Typed manifest of Comprehende's shared UI building blocks.
 * Agents: inspect this file AND `src/ui/components/ui/` (shadcn primitives: alert-dialog, badge,
 * button, button-group, collapsible, dropdown-menu, hover-card, kbd, progress, resizable,
 * segmented, separator, sheet, textarea, toggle, tooltip) before creating any new UI primitive.
 * Rules here codify the UI invariants in `.cursor/BUGBOT.md`.
 */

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

export const CATALOGUE_ENTRIES = [
  {
    id: "brief",
    name: "Brief & BriefField",
    category: "layout",
    sourcePath: "src/ui/components/GroupBrief.tsx",
    summary:
      "Header + labeled section framing for Overview, Group, and bucket briefs with wrapping kickers.",
    whenToUse: [
      "Top-level prose columns on Overview, Group, Lockfiles, or Unassigned pages.",
      "Labeled prose sections (Why, What, Groups, Sources) with an optional right-aligned section action.",
    ],
    whenNotToUse: [
      "Do not hand-build ad-hoc h1/h2 + muted kicker stacks when Brief or BriefField already owns the spacing and wrapping.",
      "Do not place full-width diff cards inside Brief; keep Brief constrained to the reading column.",
    ],
  },
  {
    id: "disclosure-toggle",
    name: "DisclosureToggle",
    category: "controls",
    sourcePath: "src/ui/components/Kicker.tsx",
    summary:
      "Low-chrome rotating chevron CollapsibleTrigger with optional neutral count badge (must live inside `<Collapsible>`).",
    whenToUse: [
      "Collapsed-by-default secondary lists such as Sources or the comment prompt preview.",
      "Inline sections that reveal detail without navigating away.",
    ],
    whenNotToUse: [
      "Do not give a disclosure button `flex-1` across an empty row gap that another handler owns.",
      "Do not use for mutually exclusive mode switches; use Segmented instead.",
    ],
  },
  {
    id: "attention",
    name: "AttentionAlert, AttentionMark & AttentionToggle",
    category: "feedback",
    sourcePath: "src/ui/components/Attention.tsx",
    summary:
      "Warm amber judgment-call callout (contract, tradeoff, product, risk), static sidebar mark, and Overview preview toggle.",
    whenToUse: [
      "Surfacing the single maintainer judgment call (`attention`) on a group brief or previewing it on Overview.",
      "Keep the icon + short label pair consistent across Overview, Sidebar, and Group.",
    ],
    whenNotToUse: [
      "Never use for bugs, lint nits, or generic info banners; Comprehende reserves amber `warn` for judgment calls and stale/error notices.",
      "Do not shrink phone tap targets below 44px when hiding or compacting chrome.",
    ],
  },
  {
    id: "segmented",
    name: "Segmented",
    category: "controls",
    sourcePath: "src/ui/components/ui/segmented.tsx",
    summary:
      "Compact mutually exclusive pill group (Unified/Split, File/Blame, Full/Comments only).",
    whenToUse: [
      "Two or three always-visible mutually exclusive view modes.",
      "Pair items with `hint` tooltips and keyboard shortcuts when applicable.",
    ],
    whenNotToUse: [
      "Do not use for 4+ choices or actions that open menus; use DropdownMenu instead.",
      "Do not squeeze neighbors at 900px; collapse or move into the Display menu when space is tight.",
    ],
  },
  {
    id: "ask-agent",
    name: "AskAgent",
    category: "controls",
    sourcePath: "src/ui/components/AskAgent.tsx",
    summary:
      "Outlined split button that copies or deep-links a scoped prompt into the user's chosen coding agent.",
    whenToUse: [
      "Handing off Overview, Group, Question, or Review Comments context to any agent target without vendor lock-in.",
    ],
    whenNotToUse: [
      "Do not use a filled primary button; AskAgent stays outlined so it never outweighs the page title or Start CTA.",
      "Do not hardcode one coding agent or harness.",
    ],
  },
  {
    id: "badge",
    name: "Badge",
    category: "feedback",
    sourcePath: "src/ui/components/ui/badge.tsx",
    summary:
      "Compact state and count chip (`neutral`, `new`, `changed`, `ref`, `outline`) built from shadcn/cva.",
    whenToUse: [
      "Small counts (Sources count), state chips with colored dots (`new`, `changed`), or inline note letters (`ref`).",
    ],
    whenNotToUse: [
      "Do not use Badge as a clickable button; wrap or use Button/Toggle primitives for interactive controls.",
      "Do not invent custom pill classes when a Badge variant exists.",
    ],
  },
  {
    id: "tooltip",
    name: "Tooltip",
    category: "feedback",
    sourcePath: "src/ui/components/ui/tooltip.tsx",
    summary: "Floating Radix tooltip with arrow caret and optional keyboard shortcut hint.",
    whenToUse: [
      "Short clarifications, keyboard shortcut hints (`<Kbd>`), and icon-only button labels.",
      "Every floating layer must stay clearly separated over underlying content.",
    ],
    whenNotToUse: [
      "Do not hide essential touch-screen text solely inside a Tooltip; phones have no hover.",
      "Do not put interactive links or forms inside a Tooltip; use HoverCard, a popover, or Sheet instead.",
    ],
  },
  {
    id: "sheet",
    name: "Sheet",
    category: "layout",
    sourcePath: "src/ui/components/ui/sheet.tsx",
    summary: "Slide-over Radix dialog drawer with backdrop overlay, border, and shadow.",
    whenToUse: [
      "Review-wide secondary workspaces such as Your comments or the mobile Groups drawer.",
      "Requires a clear SheetHeader, SheetTitle, and Escape/close handling.",
    ],
    whenNotToUse: [
      "Do not open a Sheet for inline previews that belong beside the item (use DisclosureToggle or AttentionToggle).",
    ],
  },
  {
    id: "hash-link",
    name: "HashLink",
    category: "controls",
    sourcePath: "src/ui/components/HashLink.tsx",
    summary:
      "Client-side hash router anchor that preserves middle-click / Cmd-click new-tab behavior.",
    whenToUse: [
      "Every in-app navigation link to Overview, a group, Changes, Unassigned, or Lockfiles.",
      "Add `hashLinkText` only on inline text links, never on cards or full nav rows.",
    ],
    whenNotToUse: [
      "Never nest interactive `<button>` controls inside a HashLink.",
      "Never use a plain `<button>` when a real `#hash` href can let users copy or open the link in a new tab.",
    ],
  },
  {
    id: "diff-stat",
    name: "DiffStat",
    category: "diff",
    sourcePath: "src/ui/components/DiffStat.tsx",
    summary: "Tabular monospace `−removed +added` line counts that automatically omit zero sides.",
    whenToUse: [
      "File headers, Overview bucket totals, and Overview group rows where line deltas add signal.",
    ],
    whenNotToUse: [
      "Do not show raw line deltas for mechanical/lockfile churn where file count is calmer and more accurate.",
      "Do not format `−0` or `+0`; DiffStat already suppresses zero sides.",
    ],
  },
  {
    id: "moved-chip",
    name: "MovedChip",
    category: "diff",
    sourcePath: "src/ui/components/MovedChip.tsx",
    summary: "Slate-accented provenance banner above moved code blocks pointing at the peer path.",
    whenToUse: [
      "Directly above hunks or line slices whose lines match live git `--color-moved` provenance.",
    ],
    whenNotToUse: [
      "Do not use for generic file notes or renames; use file notes or relocation badges for whole-file status.",
    ],
  },
  {
    id: "viewed-toggle",
    name: "ViewedToggle & GroupViewedToggle",
    category: "controls",
    sourcePath: "src/ui/components/ViewedToggle.tsx",
    summary:
      "Accessible checkbox toggles for marking one file or an entire group viewed, synced to session progress.",
    whenToUse: [
      "Per-file header (`ViewedToggle`), Group brief header (`GroupViewedToggle`), and skippable mechanical/mirror rows on Overview (`compact`).",
      "Sit the control next to the item it marks, and keep the word visible with a >=44px tap target on phones.",
    ],
    whenNotToUse: [
      "Do not hide the label on narrow screens or shrink the tap target below 44px.",
      "Do not park the Overview toggle on the far side of an unrelated row.",
    ],
  },
] as const satisfies readonly CatalogueEntry[];

export type CatalogueEntryId = (typeof CATALOGUE_ENTRIES)[number]["id"];
