Answer questions about this git change.

## Steps

When no question follows this paste, explain this change.

1. Resolve the pinned SHAs.
   Run `git rev-parse --verify 48446df3a30832eec4b77e1077e6d734707c02d3` and `git rev-parse --verify 6a92fd81a6a57401cc326ac3534d36e9c7be1857` in this repository.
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

base (merge-base)  48446df3a30832eec4b77e1077e6d734707c02d3

head               6a92fd81a6a57401cc326ac3534d36e9c7be1857

Named refs at pin: origin/t3/audit-codebase-slop ... t3/fix-audit-bugs

Read the diff:

git diff --find-renames 48446df3a30832eec4b77e1077e6d734707c02d3 6a92fd81a6a57401cc326ac3534d36e9c7be1857

Commits:
- 6a92fd81 fix(review): name new and gone lockfiles and binaries once in refresh
- 9319c07a fix(ui): show the image that loads, reworded sources, and closed questions
- 09e7cf0c fix(review): report lockfile, binary, and overlapping-ref changes correctly
- d1223fe9 fix(eval): report lost trials, Muse tool arguments, and the rescored producer
- d0f563d2 fix(ui): show footnotes in rendered Markdown
- e9b8b5a3 fix(ui): compare notes, captions, stories, and gone hunks in What changed
- 655beec9 fix(git): keep type changes, empty files, mode changes, and renames whole

The title:

Fix the bugs the audit found

The why:

An audit of every source file found bugs that no test caught. This fixes the ones that can happen in real use.

The what (large):

Fixes wrong or missing output in the diff, the refresh report, the UI, and the eval report.

Things to check:
- The Muse argument fix is tested on sample export data, not on a live Muse run that hunts.
- `show --file` with the old path of a rename prints the edit: one old test expected a deletion.

## Review concerns

### 01 Whole files in the diff (`git`)

A file replaced by a symlink is one modified file with both sides. Empty files and mode changes get a marker hunk, so their refs pass `validate`. `show --file` prints a renamed file as its edit, by the new or the old path.

Attention (contract):
`show --file <old path>` used to print a full deletion; it prints the rename now. An existing test expected the deletion and was changed. An empty file or a `chmod` is a hunk a review must cover, where `validate` used to reject every ref to it.

[groups/git.md](groups/git.md)

### 02 What changed page (`changes`)

The page compares notes, file notes, focus captions, stories and lost hunks. It said "The review text is the same" when only those had changed.

[groups/changes.md](groups/changes.md)

### 03 Footnotes in rendered Markdown (`footnotes`)

Footnote text shows in the rendered diff, with the label the author wrote. It was hidden, because each block renders alone and lost its definition.

[groups/footnotes.md](groups/footnotes.md)

### 04 Digest and refresh output (`refresh`)

What the review agent reads is right for lockfiles, binaries, and refs that overlap.

Attention (contract):
`refresh` counts each hunk for its most specific ref. With `shots/` in one group and `shots/a.ts` in another, an edit to `a.ts` used to report both groups as changed; now only the second is. In 2,729 saved reviews, 219 have such an overlap.

[groups/refresh.md](groups/refresh.md)

### 05 Images, sources, and phone (`polish`)

Slider and Pixel diff show the image that loads when the other is missing. A reworded source counts as a change. Opened questions close with their group.

[groups/polish.md](groups/polish.md)

### 06 Eval reports (`eval`)

The report marks a lost trial as `lost`, not as failed or ok. Muse tool calls carry their arguments, so `cli-hunt` can count. A rescore keeps the producer of the run it rescores.

[groups/eval.md](groups/eval.md)