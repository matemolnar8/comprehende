Answer questions about this review concern.

## Steps

When no question follows this paste, explain this review concern.

1. Resolve the pinned SHAs.
   Run `git rev-parse --verify b01fd10e0eeb45ecd4e74f618ae8e760ce360207` and `git rev-parse --verify 4436c6c6be2a104cc26b93158e87f06e64d03c21` in this repository.
   Done when both objects exist.

2. Load the hunks.
   A hunk ref is a pointer into the live git diff at the pinned SHAs.
   For each hunk ref, run `git diff --find-renames b01fd10e0eeb45ecd4e74f618ae8e760ce360207 4436c6c6be2a104cc26b93158e87f06e64d03c21 -- <path>` and keep the hunk whose header matches the @@ range.
   Done when every hunk ref has a matching live hunk.

3. Answer from live git.
   Read those hunks. Use the why and the what as interpretation. Live git wins when they disagree.
   When you show code, quote the live git lines.
   Done when the answer quotes the live code.

## Pin

Repository: comprehende
Origin: git@github.com:matemolnar8/comprehende.git

base (merge-base)  b01fd10e0eeb45ecd4e74f618ae8e760ce360207

head               4436c6c6be2a104cc26b93158e87f06e64d03c21

Named refs at pin: b01fd10e0eeb45ecd4e74f618ae8e760ce360207 ... origin/t3/review-comments-to-agent

Read the diff:

git diff --find-renames b01fd10e0eeb45ecd4e74f618ae8e760ce360207 4436c6c6be2a104cc26b93158e87f06e64d03c21

Review concern 04 of 06: Comments on generated text (`text`)

The what:

A comment button sits beside each why, what, attention, agent note and thing to check, and a comment shows under text equal to its quote.

Depends on:
- 02 Composer and comment cards (`composer`)

Hunk refs for this concern:
- src/ui/components/GroupBrief.tsx
- src/ui/components/Overview.tsx
- src/ui/components/Attention.tsx
- src/ui/components/NotePin.tsx
- src/ui/components/LookForList.tsx
- src/ui/components/Kicker.tsx