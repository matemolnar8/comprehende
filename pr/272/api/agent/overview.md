Answer questions about this git change.

## Steps

When no question follows this paste, explain this change.

1. Resolve the pinned SHAs.
   Run `git rev-parse --verify c0743b98623e30977ca9594aaffc918a803c2206` and `git rev-parse --verify b4a05e125412395e449c6bc16c1ba8870b57b1b7` in this repository.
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

base (merge-base)  c0743b98623e30977ca9594aaffc918a803c2206

head               b4a05e125412395e449c6bc16c1ba8870b57b1b7

Named refs at pin: origin/main ... perf/parallel-check-changed

Read the diff:

git diff --find-renames c0743b98623e30977ca9594aaffc918a803c2206 b4a05e125412395e449c6bc16c1ba8870b57b1b7

Commits:
- b4a05e12 perf(check): parallelize read-only steps and fix bare-filename grep fanout

The title:

Parallelize check:changed and fix bare-filename grep fanout

The why:

Agent history showed 37.6–65.2 minutes waiting on pnpm check:changed, including 17s runs on single-line README.md edits.

The what (small):

Runs independent read-only check:changed steps in parallel, skips unused typecheck/test steps, and stops bare root filenames like README.md from matching 34 unrelated test files.

## Review concerns

### 01 Parallel read-only checks and tighter test selection (`check-changed-perf`)

Buffers and overlaps read-only vp check, whole-project typecheck, and vp test related (running --fix first when mutating), skips empty test runs and non-TS/JSON typechecks, restricts grep needles to nested paths, and routes .md/.css/package.json edits directly to scripts/repo-hygiene.test.ts.

Attention (contract):
Bare root filenames without a slash (such as README.md) are no longer passed to git grep because they match synthetic temp repos in src/test/. Root .md, .css, and package.json changes instead trigger scripts/repo-hygiene.test.ts directly; a future test reading another bare root file would need to be wired explicitly.

[groups/check-changed-perf.md](groups/check-changed-perf.md)