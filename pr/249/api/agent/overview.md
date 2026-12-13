Answer questions about this git change.

## Steps

When no question follows this paste, explain this change.

1. Resolve the pinned SHAs.
   Run `git rev-parse --verify bd9b7f34e7236e9b120c066f8204fd08263c55c4` and `git rev-parse --verify cba7a984788219567635fd893f74e249bd4b80ca` in this repository.
   Done when both objects exist.

2. Choose the relevant review concerns.
   Read Review concerns. Fetch a concern file only when that concern is relevant to the question.
   Done when every concern the question touches has its markdown loaded.

3. Answer from live git.
   Follow those files. Use the why and the what as interpretation. Live git wins when they disagree.
   When you show code, quote the live git lines.
   Done when the answer quotes the live code.

## Pin

Repository: comprehende
Origin: git@github.com:matemolnar8/comprehende.git

base (merge-base)  bd9b7f34e7236e9b120c066f8204fd08263c55c4

head               cba7a984788219567635fd893f74e249bd4b80ca

Named refs at pin: origin/main ... HEAD

Read the diff:

git diff --find-renames bd9b7f34e7236e9b120c066f8204fd08263c55c4 cba7a984788219567635fd893f74e249bd4b80ca

Commits:
- cba7a984 fix(review): lift Overview summary citations above stretched link and list images in show help
- fe21b6dc fix(review): address round 1 review findings across live stats, Overview, CLI help, and catalogue
- 804d57a8 feat(dx): add dev-only UI catalogue, subcommand --help, and eval rule
- 5d11c078 feat(ui): add Overview attention preview and 1-click mark group viewed
- 34a57413 feat(stats): add bucket-split live diff stats to Overview and digest

The title:

Bucket diff stats, Overview triage controls, dev UI catalogue, and subcommand CLI help

The what (large):

Adds live bucketed diff stats, Overview inline attention previews with one-click group viewed toggles, a dev-only UI component catalogue, and per-subcommand CLI help.

## Review concerns

### 01 Live bucket totals in digest and API (`bucket-stats-model`)

Shared bucket definitions in `buckets.ts` power `summarizeBuckets`, `formatBucketStats`, and live `ApiReview.buckets` without changing `review.json`.

Attention (tradeoff):
`openReview` now passes `{ generated: true }` to `coverReview` on every review, not only when a group has a directory ref. That adds a `git check-attr` and generated-header scan on open so `buckets` and `skippable` agree with `digest` on `@generated` files.

[groups/bucket-stats-model.md](groups/bucket-stats-model.md)

### 02 Overview stats, attention preview, and group viewed (`overview-triage-ui`)

Overview shows bucket totals, per-group counts, an inline `AttentionToggle`, and a `GroupViewedToggle` synced with `useViewedFiles`.

Attention (product):
Overview group rows use a stretched title `HashLink` (`after:absolute after:inset-0`) with `isolate` so clicking plain summary text still opens the group while inline toggles, citations, and links sit at `z-10`. Group headers also show `Mark group viewed` on single-file groups.

[groups/overview-triage-ui.md](groups/overview-triage-ui.md)

### 03 Updated Playwright visual goldens (`ui-screenshot-goldens`)

Regenerates seven Linux Playwright screenshots for the Overview bucket strip, inline row controls, and Group header toggle; safe to skip line-by-line inspection after checking the PR screenshots.

Depends on:
- 02 Overview stats, attention preview, and group viewed (`overview-triage-ui`)

[groups/ui-screenshot-goldens.md](groups/ui-screenshot-goldens.md)

### 04 Dev-only UI component catalogue (`dev-ui-catalogue`)

Adds a typed 12-block UI manifest in `entries.ts` and a Vite dev entry (`pnpm ui:catalogue`) excluded from production builds.

[groups/dev-ui-catalogue.md](groups/dev-ui-catalogue.md)

### 05 Per-subcommand CLI help and eval guidance (`cli-subcommand-help`)

Adds focused `<command> --help` output with examples for all nine CLI commands and records the CLI-before-skill debrief rule.

[groups/cli-subcommand-help.md](groups/cli-subcommand-help.md)