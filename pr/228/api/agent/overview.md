Answer questions about this git change.

## Steps

When no question follows this paste, explain this change.

1. Resolve the pinned SHAs.
   Run `git rev-parse --verify 83108ffba0a5de51932e747fd42ce701235a5393` and `git rev-parse --verify 45e1ffb0c8d69a290c139003e4dae83f824285fd` in this repository.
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

base (merge-base)  83108ffba0a5de51932e747fd42ce701235a5393

head               45e1ffb0c8d69a290c139003e4dae83f824285fd

Named refs at pin: origin/main ... HEAD

Read the diff:

git diff --find-renames 83108ffba0a5de51932e747fd42ce701235a5393 45e1ffb0c8d69a290c139003e4dae83f824285fd

Commits:
- 45e1ffb0 CLI show: polish skill wording, test --head repeat, drop unused re-export
- 82bc89bf Allow repeated --hunk and --file flags in comprehende show

The title:

Accept repeated --hunk and --file flags in show

The why:

PR #222 turned repeated flags into an error to stop silent drops, but agents still paid multiple Node and git startups when reading cut hunks or refresh updates; Máté asked to add accept-many in a follow-up PR.

The what (small):

Lets `comprehende show` take multiple `--hunk` and `--file` flags in one call in order while keeping single-value flags strict and rejecting `--batch` mixed with `--hunk`/`--file`.

## Review concerns

### 01 Parse repeatable show targets into ShowRequest (`cli-arg-parsing`)

Replaces optional `batch`/`hunk`/`file` fields with the discriminated `ShowRequest` union (`batch` or non-empty ordered `targets`), rejects mixing `--batch` with `--hunk`/`--file`, keeps single-value flags rejecting repeats, and updates `USAGE`.

Attention (contract):
`parseArgv` now rejects `show` with no selector and `--batch` combined with `--hunk`/`--file` at parse time, and `parseCommand` returns per-command runtime shapes matching `CommandRequest`. Single-value flags (`--base`, `--head`, `--batch`, `--data`, `--out`, `--port`) still reject duplicates.

[groups/cli-arg-parsing.md](groups/cli-arg-parsing.md)

### 02 Render multiple show targets with per-file diff cache (`show-command-execution`)

Updates `cmdShow` and `main.ts` to accept `ShowRequest`, validate all hunk refs upfront, cache `readPathDiff` per `(path, oldPath)` so multiple hunks from one file run git once, and join numbered patches with `\n`.

Depends on:
- 01 Parse repeatable show targets into ShowRequest (`cli-arg-parsing`)

[groups/show-command-execution.md](groups/show-command-execution.md)

### 03 Update skill and README for batched show calls (`skill-and-docs`)

Updates step 3 of `SKILL.md` and `references/refresh.md` (plus synced `.agents/` copies) and `README.md` to pass repeated `--hunk`/`--file` flags in one `show` call.

Depends on:
- 02 Render multiple show targets with per-file diff cache (`show-command-execution`)

[groups/skill-and-docs.md](groups/skill-and-docs.md)