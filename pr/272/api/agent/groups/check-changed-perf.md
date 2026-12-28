Answer questions about this review concern.

## Steps

When no question follows this paste, explain this review concern.

1. Resolve the pinned SHAs.
   Run `git rev-parse --verify c0743b98623e30977ca9594aaffc918a803c2206` and `git rev-parse --verify b4a05e125412395e449c6bc16c1ba8870b57b1b7` in this repository.
   Done when both objects exist.

2. Load the hunks.
   A hunk ref is a pointer into the live git diff at the pinned SHAs.
   `<path>` and `<dir>/` name every change there. `<path>@<old>+<new>` names the hunk that starts at those base and head lines.
   For each hunk ref, run `git diff --find-renames c0743b98623e30977ca9594aaffc918a803c2206 b4a05e125412395e449c6bc16c1ba8870b57b1b7 -- <path>`. For a renamed file, pass the old path too.
   Done when every hunk ref has a matching live hunk.

3. Answer from live git.
   Read those hunks. Use the why and the what as interpretation. Live git wins when they disagree.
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

Review concern 01 of 01: Parallel read-only checks and tighter test selection (`check-changed-perf`)

The what:

Buffers and overlaps read-only vp check, whole-project typecheck, and vp test related (running --fix first when mutating), skips empty test runs and non-TS/JSON typechecks, restricts grep needles to nested paths, and routes .md/.css/package.json edits directly to scripts/repo-hygiene.test.ts.

Attention (contract):
Bare root filenames without a slash (such as README.md) are no longer passed to git grep because they match synthetic temp repos in src/test/. Root .md, .css, and package.json changes instead trigger scripts/repo-hygiene.test.ts directly; a future test reading another bare root file would need to be wired explicitly.

Hunk refs for this concern:
- scripts/check-changed.ts