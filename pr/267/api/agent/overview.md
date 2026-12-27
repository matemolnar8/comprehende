Answer questions about this git change.

## Steps

When no question follows this paste, explain this change.

1. Resolve the pinned SHAs.
   Run `git rev-parse --verify e9046f741713f6f29e370c4e7f109d581091d892` and `git rev-parse --verify 48446df3a30832eec4b77e1077e6d734707c02d3` in this repository.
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

base (merge-base)  e9046f741713f6f29e370c4e7f109d581091d892

head               48446df3a30832eec4b77e1077e6d734707c02d3

Named refs at pin: origin/main ... t3/audit-codebase-slop

Read the diff:

git diff --find-renames e9046f741713f6f29e370c4e7f109d581091d892 48446df3a30832eec4b77e1077e6d734707c02d3

Commits:
- 48446df3 refactor: drop impossible cases and stop swallowing errors
- 7eb2cafa docs: drop comments that repeat the code, fix wrong ones
- 427dd885 refactor: write repeated logic once
- c14725f5 test: share test setup and drop tests that repeat others
- 412f5cec refactor(api): drop payload fields no reader uses
- a2a10a72 refactor: drop options, props and wrappers nobody uses
- 1bbba424 refactor: unexport symbols used in one file only
- 99e6533f refactor: delete dead code

The title:

Remove code that does no work

The why:

A full audit of every source and test file listed code that nothing uses, repeats, or cannot run.

The what (large):

Cuts 1,265 lines in eight passes, one commit each. The CLI and the UI work as before.

Things to check:
- Payload fields leave `/api`: check that no script of yours outside this repo reads them.
- Read errors that were silent now throw, in the eval scripts and in the Shiki manifest reader.

## Review concerns

### 01 Dead code (`dead`)

Deletes functions, types, re-exports, shadcn parts and CSS that nothing calls. Each file note names what went.

[groups/dead.md](groups/dead.md)

### 02 Local-only exports (`unexport`)

Drops the `export` keyword from names that only their own file uses. The code itself does not change.

[groups/unexport.md](groups/unexport.md)

### 03 Options with one value (`unused-options`)

Removes options, props, variants and one-use wrappers that every caller leaves at the same value. Each file note names what went.

[groups/unused-options.md](groups/unused-options.md)

### 04 Unread payload fields (`payload`)

`/api` payloads lose fields that no UI or agent code reads: commit author and date, hunk `header` and `language`, file `language`, coverage totals, the stale list, and hunk counts.

Attention (contract):
`serve` and exported sites return smaller JSON. A script outside this repo that reads `commits[].author`, `coverage.totalHunks`, `stale`, or a hunk `language` gets `undefined`. `review.json` itself keeps its shape.

[groups/payload.md](groups/payload.md)

### 05 Tests (`tests`)

`tempRoots()` and one server teardown replace cleanup code pasted in each test file. Tests that repeat another test, or that cannot fail, are cut or made to fail when the code breaks.

[groups/tests.md](groups/tests.md)

### 06 Repeated logic (`repeats`)

Keeps one copy of logic that was written two or three times, such as `appendToMap`, the GitHub remote parser, the Shiki manifest reader, and the headless process runner.

[groups/repeats.md](groups/repeats.md)

### 07 Comments (`comments`)

Deletes comments that repeat the code and corrects ones that said something untrue.

[groups/comments.md](groups/comments.md)

### 08 Impossible cases and hidden errors (`impossible`)

Removes checks for states the types rule out. Reads that hid every error now accept only a missing file and throw on the rest.

Attention (contract):
A broken file now stops the command. An unreadable `.env`, a corrupt `shiki-langs.json` or `shiki-themes.json`, and a failed `rubric` read used to count as missing. `--rescore` needs a readable `summary.json` here; the next branch lets a missing one through again.

[groups/impossible.md](groups/impossible.md)