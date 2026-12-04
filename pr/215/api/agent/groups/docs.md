Answer questions about this review concern.

## Steps

When no question follows this paste, explain this review concern.

1. Resolve the pinned SHAs.
   Run `git rev-parse --verify b01fd10e0eeb45ecd4e74f618ae8e760ce360207` and `git rev-parse --verify 48dc7bdb071186f3bad949c6dab4a7c192e9882e` in this repository.
   Done when both objects exist.

2. Load the hunks.
   A hunk ref is a pointer into the live git diff at the pinned SHAs.
   For each hunk ref, run `git diff --find-renames b01fd10e0eeb45ecd4e74f618ae8e760ce360207 48dc7bdb071186f3bad949c6dab4a7c192e9882e -- <path>` and keep the hunk whose header matches the @@ range.
   Done when every hunk ref has a matching live hunk.

3. Answer from live git.
   Read those hunks. Use the why and the what as interpretation. Live git wins when they disagree.
   When you show code, quote the live git lines.
   Done when the answer quotes the live code.

## Pin

Repository: comprehende
Origin: git@github.com:matemolnar8/comprehende.git

base (merge-base)  b01fd10e0eeb45ecd4e74f618ae8e760ce360207

head               48dc7bdb071186f3bad949c6dab4a7c192e9882e

Named refs at pin: b01fd10e0eeb45ecd4e74f618ae8e760ce360207 ... origin/t3/review-comments-to-agent

Read the diff:

git diff --find-renames b01fd10e0eeb45ecd4e74f618ae8e760ce360207 48dc7bdb071186f3bad949c6dab4a7c192e9882e

Review concern 06 of 06: README and screenshot scenes (`docs`)

The what:

The README explains commenting and sending, and `ui-screenshots.ts` adds three scenes that drive the real UI to add comments.

Depends on:
- 03 Line comments in diffs (`lines`)
- 04 Comments on generated text (`text`)
- 05 Comments sheet and Send to agent (`send`)

Hunk refs for this concern:
- README.md
- CONTRIBUTING.md
- scripts/ui-screenshots.ts