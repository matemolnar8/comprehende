Answer questions about this review concern.

## Steps

When no question follows this paste, explain this review concern.

1. Resolve the pinned SHAs.
   Run `git rev-parse --verify 2d90517e0ff1c7c71c08c610c6c61d997102027b` and `git rev-parse --verify 2ee7f41c8bad29902f5ea86e8b6774d7977d11ef` in this repository.
   Done when both objects exist.

2. Load the hunks.
   A hunk ref is a pointer into the live git diff at the pinned SHAs.
   `<path>` and `<dir>/` name every change there. `<path>@<old>+<new>` names the hunk that starts at those base and head lines.
   For each hunk ref, run `git diff --find-renames 2d90517e0ff1c7c71c08c610c6c61d997102027b 2ee7f41c8bad29902f5ea86e8b6774d7977d11ef -- <path>`. For a renamed file, pass the old path too.
   Done when every hunk ref has a matching live hunk.

3. Answer from live git.
   Read those hunks. Use the why and the what as interpretation. Live git wins when they disagree.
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

Review concern 01 of 01: Parallel read-only checks and tighter root-file test routing (`check-changed-perf`)

The what:

Buffers and overlaps read-only vp check, whole-project typecheck, and vp test related (keeping --fix serial first), skips typecheck unless TS/JSON/pnpm-lock/pnpm-workspace files changed, restricts git grep to nested paths, and routes Markdown, CSS, and package.json directly to docs-claims, repo-hygiene, and skill-structure tests.

Attention (contract):
Bare root filenames without a slash (such as README.md or package.json) no longer go to git grep because they match synthetic temp repos in src/test/. Instead they route explicitly to docs-claims.test.ts, repo-hygiene.test.ts, and skill-structure.test.ts; a future test reading another bare root file must be added to extraRootTests.

Hunk refs for this concern:
- scripts/check-changed.ts