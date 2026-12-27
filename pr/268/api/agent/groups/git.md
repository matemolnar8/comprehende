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

Review concern 01 of 06: Whole files in the diff (`git`)

The what:

A file replaced by a symlink is one modified file with both sides. Empty files and mode changes get a marker hunk, so their refs pass `validate`. `show --file` prints a renamed file as its edit, by the new or the old path.

Attention (contract):
`show --file <old path>` used to print a full deletion; it prints the rename now. An existing test expected the deletion and was changed. An empty file or a `chmod` is a hunk a review must cover, where `validate` used to reject every ref to it.

Hunk refs for this concern:
- src/api/live.ts@342+346
- src/api/types.ts@46+46
- src/cli/commands.test.ts@23+23
- src/cli/commands.test.ts@255+261
- src/cli/commands.test.ts@375+396
- src/cli/commands.test.ts@419+440
- src/cli/commands.ts@1+1
- src/cli/commands.ts@167+170
- src/cli/commands.ts@192+191
- src/git/diff.test.ts@186+186
- src/git/diff.ts@287+282
- src/git/diff.ts@471+482
- src/git/diff.ts@487+500
- src/git/diff.ts@504+526
- src/git/diff.ts@568+590
- src/git/diff.ts@581+609
- src/git/diff.ts@594+686
- src/git/diff.ts@646+738
- src/ui/components/FileNav.tsx@42+42
- src/ui/components/FileNav.tsx@586+586
- src/ui/components/HunkView.tsx@17+17
- src/ui/components/HunkView.tsx@74+74
- src/ui/components/HunkView.tsx@107+107
- src/ui/components/HunkView.tsx@149+149
- src/ui/components/HunkView.tsx@180+180
- src/ui/components/HunkView.tsx@241+241
- src/ui/components/HunkView.tsx@279+279
- src/ui/components/HunkView.tsx@303+303
- src/ui/components/HunkView.tsx@333+333
- src/ui/lib/group-files.ts@9+9
- src/ui/lib/group-files.ts@48+49
- src/ui/lib/relocation.test.ts@1+1
- src/ui/lib/relocation.test.ts@96+96
- src/ui/lib/relocation.ts@16+16