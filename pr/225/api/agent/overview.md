Answer questions about this git change.

## Steps

When no question follows this paste, explain this change.

1. Resolve the pinned SHAs.
   Run `git rev-parse --verify 818e31a91156cc43fc01b73dd487a58c2ef4c2eb` and `git rev-parse --verify c771f88b51206368f399551f80333eb73b7bd5be` in this repository.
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

base (merge-base)  818e31a91156cc43fc01b73dd487a58c2ef4c2eb

head               c771f88b51206368f399551f80333eb73b7bd5be

Named refs at pin: origin/main ... origin/t3/docs-claim-check

Read the diff:

git diff --find-renames 818e31a91156cc43fc01b73dd487a58c2ef4c2eb c771f88b51206368f399551f80333eb73b7bd5be

Commits:
- c771f88b Docs check: check both ends of a path:line range
- eecb332d Docs: check paths, links and pnpm scripts our Markdown names

Sources:
- transcript Agent reliability audit · Dec 6 Stale script names and pointers to removed files in docs

The title:

Docs: check paths, links and pnpm scripts our Markdown names

The why:

One [docs audit](source:s1) found 11 factual errors in 7 Markdown files after the agent said it had checked them.

The what (small):

A test fails when our Markdown names a missing path, line, link, or `pnpm` script.

## Review concerns

### 01 Markdown claim checker (`docs-claims`)

`docClaimErrors` checks backticked repo paths with an optional `:line` or `:start-end`, relative links, and `pnpm <script>` calls; the test runs it over every tracked Markdown file.

Attention (tradeoff):
A backticked word counts as a path only when it starts with a tracked top-level directory or names a tracked root file, and words with `<`, `*`, `$`, `@`, or `...` are skipped. This keeps placeholders such as `src/<name>.ts` quiet, but a typo in an unknown top-level directory, or a path inside a fenced block, is never checked. `exists` reads the working tree, so an uncommitted file passes locally and fails in CI.

[groups/docs-claims.md](groups/docs-claims.md)