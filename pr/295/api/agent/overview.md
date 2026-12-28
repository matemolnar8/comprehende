Answer questions about this git change.

## Steps

When no question follows this paste, explain this change.

1. Resolve the pinned SHAs.
   Run `git rev-parse --verify 49e3edb4757802e93cfa1e155f386e054669b675` and `git rev-parse --verify db9c266b6d11d4a3e9ce0532bfd1a4eee07f8757` in this repository.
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

base (merge-base)  49e3edb4757802e93cfa1e155f386e054669b675

head               db9c266b6d11d4a3e9ce0532bfd1a4eee07f8757

Named refs at pin: origin/main ... HEAD

Read the diff:

git diff --find-renames 49e3edb4757802e93cfa1e155f386e054669b675 db9c266b6d11d4a3e9ce0532bfd1a4eee07f8757

Commits:
- db9c266b Merge remote-tracking branch 'origin/main' into fix/ask-agent-range
- 6b6c0e05 fix(prompt): give the agent the same diff the review page shows

Sources:
- pr PR #295
  https://github.com/matemolnar8/comprehende/pull/295

The title:

Give the agent the same diff the review page shows

The why:

After the base branch moved on, the prompt gave the agent the wrong diff: newer work on the base looked undone [PR #295](source:p1).

The what (small):

Agent prompts now start at the merge base instead of the base tip, and the commit list holds only the commits of the change.

Things to check:
- [PR #295](source:p1) says a hosted review keeps the old prompt until it is exported again. No hunk changes a hosted file, so each affected review needs a new export.

## Review concerns

### 01 Prompt starts at the merge base (`merge-base`)

`pinBlock` and `stepsBlock` print and diff from the new `resolved.mergeBaseSha`, which `openDiff` copies from the pinned range. `resolved.baseSha` stays the tip of the base ref.

Attention (contract):
When the base has moved, the prompt names the merge base, and the page header still names `resolved.baseSha`, the base tip. A user who compares the two sees two different commits. Decide if the header can stay as it is; the keys of saved comments and viewed files also use the base tip.

[groups/merge-base.md](groups/merge-base.md)

### 02 Commits of the change only (`commit-list`)

`listCommits` uses `base..head` instead of `base...head`, so a commit that only the base has no longer shows in the prompt or in `review.json`.

[groups/commit-list.md](groups/commit-list.md)