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

Review concern 05 of 06: Comments sheet and Send to agent (`send`)

The what:

The header's comments button opens a sheet with the list, the prompt, and Send to agent, which reuses `AskAgent` and its targets.

Attention (product):
The prompt tells the agent to fix the comments if the change is the user's, and otherwise to show them and then post them where the change is under review. The agent decides ownership itself, from the pin and the forge it finds. Decide whether that single prompt is right, or whether the sheet should ask fix or post.

Depends on:
- 01 Comment model and prompt (`model`)

Hunk refs for this concern:
- src/ui/components/CommentsSheet.tsx
- src/ui/components/AskAgent.tsx
- src/ui/components/Header.tsx
- src/ui/components/MobileShell.tsx