Answer questions about this review concern.

## Steps

When no question follows this paste, explain this review concern.

1. Resolve the pinned SHAs.
   Run `git rev-parse --verify 48446df3a30832eec4b77e1077e6d734707c02d3` and `git rev-parse --verify 6a92fd81a6a57401cc326ac3534d36e9c7be1857` in this repository.
   Done when both objects exist.

2. Load the hunks.
   A hunk ref is a pointer into the live git diff at the pinned SHAs.
   `<path>` and `<dir>/` name every change there. `<path>@<old>+<new>` names the hunk that starts at those base and head lines.
   For each hunk ref, run `git diff --find-renames 48446df3a30832eec4b77e1077e6d734707c02d3 6a92fd81a6a57401cc326ac3534d36e9c7be1857 -- <path>`. For a renamed file, pass the old path too.
   Done when every hunk ref has a matching live hunk.

3. Answer from live git.
   Read those hunks. Use the why and the what as interpretation. Live git wins when they disagree.
   When you show code, quote the live git lines.
   Done when the answer quotes the live code.

## Pin

Repository: comprehende
Origin: git@github.com:matemolnar8/comprehende.git

base (merge-base)  48446df3a30832eec4b77e1077e6d734707c02d3

head               6a92fd81a6a57401cc326ac3534d36e9c7be1857

Named refs at pin: origin/t3/audit-codebase-slop ... t3/fix-audit-bugs

Read the diff:

git diff --find-renames 48446df3a30832eec4b77e1077e6d734707c02d3 6a92fd81a6a57401cc326ac3534d36e9c7be1857

Review concern 03 of 06: Footnotes in rendered Markdown (`footnotes`)

The what:

Footnote text shows in the rendered diff, with the label the author wrote. It was hidden, because each block renders alone and lost its definition.

Hunk refs for this concern:
- e2e/ui.spec.ts@13+13
- e2e/ui.spec.ts@1676+1710
- src/ui/lib/markdown-diff.test.ts@177+177
- src/ui/lib/markdown-diff.ts@2+2
- src/ui/lib/markdown-diff.ts@130+130
- src/ui/lib/markdown-diff.ts@158+179