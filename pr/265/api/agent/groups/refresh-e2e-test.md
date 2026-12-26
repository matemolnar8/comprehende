Answer questions about this review concern.

## Steps

When no question follows this paste, explain this review concern.

1. Resolve the pinned SHAs.
   Run `git rev-parse --verify 636e1c670bfedc1adeff5127431427f8bfdaf908` and `git rev-parse --verify c56e47c6c59fab67bb57509de4438350692fdac7` in this repository.
   Done when both objects exist.

2. Load the hunks.
   A hunk ref is a pointer into the live git diff at the pinned SHAs.
   For each hunk ref, run `git diff --find-renames 636e1c670bfedc1adeff5127431427f8bfdaf908 c56e47c6c59fab67bb57509de4438350692fdac7 -- <path>` and keep the hunk whose header matches the @@ range.
   Done when every hunk ref has a matching live hunk.

3. Answer from live git.
   Read those hunks. Use the why and the what as interpretation. Live git wins when they disagree.
   When you show code, quote the live git lines.
   Done when the answer quotes the live code.

## Pin

Repository: comprehende
Origin: git@github.com:matemolnar8/comprehende.git

base (merge-base)  636e1c670bfedc1adeff5127431427f8bfdaf908

head               c56e47c6c59fab67bb57509de4438350692fdac7

Named refs at pin: origin/main ... HEAD

Read the diff:

git diff --find-renames 636e1c670bfedc1adeff5127431427f8bfdaf908 c56e47c6c59fab67bb57509de4438350692fdac7

Review concern 03 of 03: Static max-age=600 refresh regression test (`refresh-e2e-test`)

The what:

Adds an end-to-end Playwright test serving three exported revisions under Cache-Control: max-age=600 with content-hashed ETags to verify Refresh, reload, 304 revalidation, Pixel diff updates, Inspector refresh, and scroll/draft preservation.

Depends on:
- 01 API revalidation and in-place group refresh (`revalidation-and-refresh`)
- 02 Image loader revalidation and Markdown/Inspector routing (`image-revalidation`)

Hunk refs for this concern:
- e2e/ui.spec.ts