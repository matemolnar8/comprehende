Answer questions about this review concern.

## Steps

When no question follows this paste, explain this review concern.

1. Resolve the pinned SHAs.
   Run `git cat-file -t db9c266b6d11d4a3e9ce0532bfd1a4eee07f8757` and `git cat-file -t 46a168a8edbd36ea700ff70267f2fe43bf167ec8` in this repository.
   Done when both print `commit`.

2. Load the hunks.
   A hunk ref is a pointer into the live git diff at the pinned SHAs.
   `<path>` and `<dir>/` name every change there. `<path>@<old>+<new>` names the hunk that starts at those base and head lines.
   At the root of the repository, run `git diff --find-renames --find-copies db9c266b6d11d4a3e9ce0532bfd1a4eee07f8757 46a168a8edbd36ea700ff70267f2fe43bf167ec8 -- <paths>` once, with the path of every hunk ref and the old path of every renamed or copied file.
   Done when every hunk ref has a matching live hunk.

3. Answer from live git.
   Read those hunks. Use the why and the what as interpretation. Live git wins when they disagree.
   When you show code, quote the live git lines.
   Done when the answer quotes the live code.

## Pin

Repository: comprehende
Origin: git@github.com:matemolnar8/comprehende.git

base (merge-base)  db9c266b6d11d4a3e9ce0532bfd1a4eee07f8757

head               46a168a8edbd36ea700ff70267f2fe43bf167ec8

Named refs at pin: origin/fix/ask-agent-range ... fix/ask-agent-group

The whole diff:

git diff --find-renames --find-copies db9c266b6d11d4a3e9ce0532bfd1a4eee07f8757 46a168a8edbd36ea700ff70267f2fe43bf167ec8

Review concern 01 of 02: One diff command and a rename list (`group-diff`)

The why:

`git rev-parse --verify` accepts a full SHA that is not in the repository, so the old check could not fail, as [the commit](https://github.com/matemolnar8/comprehende/commit/13cdd8b1fc98d5ff4357e431fac8b88f07961582) says.

The what:

The agent file of a group now has a "Renamed or copied files:" list, and step 2 asks for one `git diff` with all paths, not one command per hunk ref. Step 1 checks the pinned commits with `git cat-file -t`.

Hunk refs for this concern:
- src/api/agent-md.ts@72+88
- src/api/agent-md.ts@85+101
- src/api/agent-md.ts@137+153
- src/api/agent-md.ts@155+175
- src/api/agent-md.ts@179+200
- src/api/agent-md.test.ts@109+109
- src/ui/lib/review-comments.test.ts