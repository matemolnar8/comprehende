Answer questions about this review concern.

## Steps

When no question follows this paste, explain this review concern.

1. Resolve the pinned SHAs.
   Run `git rev-parse --verify 48446df3a30832eec4b77e1077e6d734707c02d3` and `git rev-parse --verify 9319c07a70c145108f5338f3ac5b42cab5e99c79` in this repository.
   Done when both objects exist.

2. Load the hunks.
   A hunk ref is a pointer into the live git diff at the pinned SHAs.
   `<path>` and `<dir>/` name every change there. `<path>@<old>+<new>` names the hunk that starts at those base and head lines.
   For each hunk ref, run `git diff --find-renames 48446df3a30832eec4b77e1077e6d734707c02d3 9319c07a70c145108f5338f3ac5b42cab5e99c79 -- <path>`. For a renamed file, pass the old path too.
   Done when every hunk ref has a matching live hunk.

3. Answer from live git.
   Read those hunks. Use the why and the what as interpretation. Live git wins when they disagree.
   When you show code, quote the live git lines.
   Done when the answer quotes the live code.

## Pin

Repository: comprehende
Origin: git@github.com:matemolnar8/comprehende.git

base (merge-base)  48446df3a30832eec4b77e1077e6d734707c02d3

head               9319c07a70c145108f5338f3ac5b42cab5e99c79

Named refs at pin: t3/audit-codebase-slop ... t3/fix-audit-bugs

Read the diff:

git diff --find-renames 48446df3a30832eec4b77e1077e6d734707c02d3 9319c07a70c145108f5338f3ac5b42cab5e99c79

Review concern 04 of 06: Digest and refresh output (`refresh`)

The what:

What the review agent reads is right for lockfiles, binaries, and refs that overlap.

Attention (contract):
`refresh` counts each hunk for its most specific ref. With `shots/` in one group and `shots/a.ts` in another, an edit to `a.ts` used to report both groups as changed; now only the second is. In 2,729 saved reviews, 219 have such an overlap.

Hunk refs for this concern:
- src/api/agent-md.test.ts@55+55
- src/api/agent-md.ts@71+71
- src/cli/commands.ts@1+1
- src/cli/commands.ts@451+447
- src/cli/commands.ts@467+468
- src/git/diff.ts@272+272
- src/git/diff.ts@287+282
- src/git/repo.test.ts@35+35
- src/git/repo.test.ts@44+44
- src/git/repo.ts@94+94
- src/review/anchors.test.ts@241+241
- src/review/digest.test.ts@550+550
- src/review/digest.test.ts@562+562
- src/review/digest.ts@11+11
- src/review/digest.ts@211+219
- src/review/digest.ts@255+264
- src/review/refresh.test.ts@106+106
- src/review/refresh.test.ts@134+138
- src/review/refresh.test.ts@244+271
- src/review/refresh.test.ts@351+382
- src/review/refresh.test.ts@429+464
- src/review/refresh.test.ts@469+509
- src/review/refresh.test.ts@535+585
- src/review/refresh.test.ts@547+601
- src/review/refresh.ts@53+53
- src/review/refresh.ts@67+70
- src/review/refresh.ts@157+162
- src/review/refresh.ts@180+182
- src/review/refresh.ts@208+207
- src/review/refresh.ts@235+221
- src/review/refresh.ts@321+305
- src/review/refresh.ts@352+333
- src/review/refresh.ts@486+475
- src/review/refresh.ts@494+491
- src/review/refresh.ts@510+507
- src/review/refresh.ts@549+546
- src/schema/hunk-meta.ts@23+23
- src/schema/parse.test.ts@834+834