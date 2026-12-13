Answer questions about this review concern.

## Steps

When no question follows this paste, explain this review concern.

1. Resolve the pinned SHAs.
   Run `git rev-parse --verify bd9b7f34e7236e9b120c066f8204fd08263c55c4` and `git rev-parse --verify cba7a984788219567635fd893f74e249bd4b80ca` in this repository.
   Done when both objects exist.

2. Load the hunks.
   A hunk ref is a pointer into the live git diff at the pinned SHAs.
   For each hunk ref, run `git diff --find-renames bd9b7f34e7236e9b120c066f8204fd08263c55c4 cba7a984788219567635fd893f74e249bd4b80ca -- <path>` and keep the hunk whose header matches the @@ range.
   Done when every hunk ref has a matching live hunk.

3. Answer from live git.
   Read those hunks. Use the why and the what as interpretation. Live git wins when they disagree.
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

Review concern 05 of 05: Per-subcommand CLI help and eval guidance (`cli-subcommand-help`)

Part: Dev DX and CLI help

The what:

Adds focused `<command> --help` output with examples for all nine CLI commands and records the CLI-before-skill debrief rule.

Hunk refs for this concern:
- src/cli/args.ts
- src/cli/main.ts
- src/cli/args.test.ts
- docs/eval.md
- CONTRIBUTING.md