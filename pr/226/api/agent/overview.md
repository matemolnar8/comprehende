Answer questions about this git change.

## Steps

When no question follows this paste, explain this change.

1. Resolve the pinned SHAs.
   Run `git rev-parse --verify 818e31a91156cc43fc01b73dd487a58c2ef4c2eb` and `git rev-parse --verify 307cd903585ef85398010af8cf20af193a95b00c` in this repository.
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

base (merge-base)  818e31a91156cc43fc01b73dd487a58c2ef4c2eb

head               307cd903585ef85398010af8cf20af193a95b00c

Named refs at pin: origin/main ... t3/trim-tests

Read the diff:

git diff --find-renames 818e31a91156cc43fc01b73dd487a58c2ef4c2eb 307cd903585ef85398010af8cf20af193a95b00c

Commits:
- 307cd903 Cleanup: delete dead code that only tests kept alive
- 1fe0e681 Tests: drop tests that repeat the code, the types, or another test

Sources:
- transcript Claude Code session · Dec 6 Rate all 534 tests; drop the low-signal ones.

The title:

Tests: drop tests that restate the code, the types, or another test

The why:

Máté asked to [keep tests that give useful, clear signals](source:s1) and drop the ones with no real-world impact.

The what (small):

Removes and loosens low-signal tests, and deletes code only tests used.

## Review concerns

### 01 Tests that add no signal (`drops`)

Deletes tests and assertions that repeat a type zod or tsc enforces, a trivial default, a library behaviour, or another test.

Attention (risk):
Two removed assertions checked that no patch text reaches output: `agentClipboardPrompt` with no question, and `formatDigest` with a secret added line. Both functions use fixed templates today, so the checks fail only if a later change adds hunk lines. Decide if the project's no-patch-text rule deserves these guards.

[groups/drops.md](groups/drops.md)

### 02 Copy pins loosened to logic (`copy-pins`)

Tests that pinned whole UI strings now match only the number, path, or order the code computes, so a wording change does not fail them.

[groups/copy-pins.md](groups/copy-pins.md)

### 03 Punctuation test that can fail (`punctuation`)

The `wordMarks` punctuation test now shares words and brackets between lines, and expects one mark, from `c` to `d`. The old pair shared nothing but punctuation, so it passed with the rule deleted.

[groups/punctuation.md](groups/punctuation.md)

### 04 Code only tests used (`dead-code`)

Deletes `isImageSlot`, `formatHunkRef`, `hunkRangeLabel`, and a no-op theme branch, with the tests that called them.

[groups/dead-code.md](groups/dead-code.md)