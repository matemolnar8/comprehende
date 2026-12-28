Answer questions about this git change.

## Steps

When no question follows this paste, explain this change.

1. Resolve the pinned SHAs.
   Run `git cat-file -t db9c266b6d11d4a3e9ce0532bfd1a4eee07f8757` and `git cat-file -t 46a168a8edbd36ea700ff70267f2fe43bf167ec8` in this repository.
   Done when both print `commit`.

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

base (merge-base)  db9c266b6d11d4a3e9ce0532bfd1a4eee07f8757

head               46a168a8edbd36ea700ff70267f2fe43bf167ec8

Named refs at pin: origin/fix/ask-agent-range ... fix/ask-agent-group

The whole diff:

git diff --find-renames --find-copies db9c266b6d11d4a3e9ce0532bfd1a4eee07f8757 46a168a8edbd36ea700ff70267f2fe43bf167ec8

Commits:
- 46a168a8 fix(prompt): give the agent links it can open instead of source: links
- 13cdd8b1 fix(prompt): read a group's renamed files as edits, with one diff command

Sources:
- pr PR #296
  https://github.com/matemolnar8/comprehende/pull/296
- pr PR #295
  https://github.com/matemolnar8/comprehende/pull/295
- commit 13cdd8b1
  https://github.com/matemolnar8/comprehende/commit/13cdd8b1fc98d5ff4357e431fac8b88f07961582
- commit 46a168a8
  https://github.com/matemolnar8/comprehende/commit/46a168a8edbd36ea700ff70267f2fe43bf167ec8

The title:

Show the agent renamed files as edits and links it can open

The why:

The file that "Ask agent" gives for one group led to a diff that shows a renamed file as new, and it had links that open only in our page, as [PR #296](https://github.com/matemolnar8/comprehende/pull/296) says.

The what (small):

The agent file of a group lists its renamed files and asks for one `git diff`, and the agent files get source links that an agent can open.

Things to check:
- [PR #296](https://github.com/matemolnar8/comprehende/pull/296) asks you to decide first whether to keep or close this change. It says no hosted review has a rename, and an earlier search found one real use of a group file.
- [PR #296](https://github.com/matemolnar8/comprehende/pull/296) builds on [PR #295](https://github.com/matemolnar8/comprehende/pull/295), which must merge first. #295 made the pinned base the merge base, and the new commands use that commit.

## Review concerns

### 01 One diff command and a rename list (`group-diff`)

The agent file of a group now has a "Renamed or copied files:" list, and step 2 asks for one `git diff` with all paths, not one command per hunk ref. Step 1 checks the pinned commits with `git cat-file -t`.

[groups/group-diff.md](groups/group-diff.md)

### 02 Source links an agent can open (`source-links`)

`resolveCitations` moves from the comments prompt to `src/api/agent-md.ts`, and `agentMd` runs it on the overview file and each group file. A link gets the URL of its source, or becomes its text when the source has no URL.

Attention (tradeoff):
`resolveCitations` tells a code example from a real link by the id, not by the Markdown. `` `[text](source:id)` `` stays because no source has the id `id`, but the same code with a real id such as `s1` gets the URL. [PR #296](https://github.com/matemolnar8/comprehende/pull/296) accepts this, because one hosted review has such an example. Decide whether that is good enough.

[groups/source-links.md](groups/source-links.md)