Answer questions about this review concern.

## Steps

When no question follows this paste, explain this review concern.

1. Resolve the pinned SHAs.
   Run `git rev-parse --verify 818e31a91156cc43fc01b73dd487a58c2ef4c2eb` and `git rev-parse --verify c771f88b51206368f399551f80333eb73b7bd5be` in this repository.
   Done when both objects exist.

2. Load the hunks.
   A hunk ref is a pointer into the live git diff at the pinned SHAs.
   For each hunk ref, run `git diff --find-renames 818e31a91156cc43fc01b73dd487a58c2ef4c2eb c771f88b51206368f399551f80333eb73b7bd5be -- <path>` and keep the hunk whose header matches the @@ range.
   Done when every hunk ref has a matching live hunk.

3. Answer from live git.
   Read those hunks. Use the why and the what as interpretation. Live git wins when they disagree.
   When you show code, quote the live git lines.
   Done when the answer quotes the live code.

## Pin

Repository: comprehende
Origin: git@github.com:matemolnar8/comprehende.git

base (merge-base)  818e31a91156cc43fc01b73dd487a58c2ef4c2eb

head               c771f88b51206368f399551f80333eb73b7bd5be

Named refs at pin: origin/main ... origin/t3/docs-claim-check

Read the diff:

git diff --find-renames 818e31a91156cc43fc01b73dd487a58c2ef4c2eb c771f88b51206368f399551f80333eb73b7bd5be

Review concern 01 of 01: Markdown claim checker (`docs-claims`)

The what:

`docClaimErrors` checks backticked repo paths with an optional `:line` or `:start-end`, relative links, and `pnpm <script>` calls; the test runs it over every tracked Markdown file.

Attention (tradeoff):
A backticked word counts as a path only when it starts with a tracked top-level directory or names a tracked root file, and words with `<`, `*`, `$`, `@`, or `...` are skipped. This keeps placeholders such as `src/<name>.ts` quiet, but a typo in an unknown top-level directory, or a path inside a fenced block, is never checked. `exists` reads the working tree, so an uncommitted file passes locally and fails in CI.

Hunk refs for this concern:
- scripts/docs-claims.ts
- scripts/docs-claims.test.ts