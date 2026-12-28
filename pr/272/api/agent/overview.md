Answer questions about this git change.

## Steps

When no question follows this paste, explain this change.

1. Resolve the pinned SHAs.
   Run `git rev-parse --verify 2d90517e0ff1c7c71c08c610c6c61d997102027b` and `git rev-parse --verify 2ee7f41c8bad29902f5ea86e8b6774d7977d11ef` in this repository.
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

base (merge-base)  2d90517e0ff1c7c71c08c610c6c61d997102027b

head               2ee7f41c8bad29902f5ea86e8b6774d7977d11ef

Named refs at pin: origin/main ... perf/parallel-check-changed

Read the diff:

git diff --find-renames 2d90517e0ff1c7c71c08c610c6c61d997102027b 2ee7f41c8bad29902f5ea86e8b6774d7977d11ef

Commits:
- 2ee7f41c fix(check): route root docs to docs-claims and package.json to skill-structure
- 905457bb fix(check): include skill-sync.test.ts when package.json changes
- c0cf9740 Merge remote-tracking branch 'origin/main' into perf/parallel-check-changed
- b4a05e12 perf(check): parallelize read-only steps and fix bare-filename grep fanout

The title:

Parallelize check:changed and avoid 34-file test fanout on root docs

The why:

Agent history showed 37.6–65.2 minutes waiting on pnpm check:changed, including 9.4s runs on single-line README.md edits.

The what (small):

Overlaps independent read-only check:changed steps with ordered buffered output, skips unused typechecks, and routes root docs and package.json directly to their owning test suites.

## Review concerns

### 01 Parallel read-only checks and tighter root-file test routing (`check-changed-perf`)

Buffers and overlaps read-only vp check, whole-project typecheck, and vp test related (keeping --fix serial first), skips typecheck unless TS/JSON/pnpm-lock/pnpm-workspace files changed, restricts git grep to nested paths, and routes Markdown, CSS, and package.json directly to docs-claims, repo-hygiene, and skill-structure tests.

Attention (contract):
Bare root filenames without a slash (such as README.md or package.json) no longer go to git grep because they match synthetic temp repos in src/test/. Instead they route explicitly to docs-claims.test.ts, repo-hygiene.test.ts, and skill-structure.test.ts; a future test reading another bare root file must be added to extraRootTests.

[groups/check-changed-perf.md](groups/check-changed-perf.md)