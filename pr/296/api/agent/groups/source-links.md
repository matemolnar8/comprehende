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

Review concern 02 of 02: Source links an agent can open (`source-links`)

The what:

`resolveCitations` moves from the comments prompt to `src/api/agent-md.ts`, and `agentMd` runs it on the overview file and each group file. A link gets the URL of its source, or becomes its text when the source has no URL.

Attention (tradeoff):
`resolveCitations` tells a code example from a real link by the id, not by the Markdown. `` `[text](source:id)` `` stays because no source has the id `id`, but the same code with a real id such as `s1` gets the URL. [PR #296](https://github.com/matemolnar8/comprehende/pull/296) accepts this, because one hosted review has such an example. Decide whether that is good enough.

Hunk refs for this concern:
- src/api/agent-md.ts@1+1
- src/api/agent-md.ts@12+12
- src/api/agent-md.test.ts@142+154
- src/ui/lib/review-comments.ts