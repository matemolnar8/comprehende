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

Review concern 02 of 06: What changed page (`changes`)

The what:

The page compares notes, file notes, focus captions, stories and lost hunks. It said "The review text is the same" when only those had changed.

Hunk refs for this concern:
- src/api/changes.test.ts@54+54
- src/api/changes.test.ts@85+86
- src/api/changes.test.ts@196+209
- src/api/live.ts@1+1
- src/api/live.ts@8+8
- src/api/live.ts@70+72
- src/api/live.ts@512+519
- src/api/live.ts@525+535
- src/api/live.ts@707+721
- src/api/live.ts@774+816
- src/api/live.ts@794+833
- src/api/live.ts@816+856
- src/api/live.ts@834+877
- src/api/types.ts@95+97
- src/api/types.ts@109+112
- src/api/types.ts@121+130
- src/review/refresh.test.ts@678+786
- src/ui/components/Changes.tsx@22+22
- src/ui/components/Changes.tsx@45+45
- src/ui/components/Changes.tsx@58+59
- src/ui/components/Changes.tsx@136+138