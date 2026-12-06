Answer questions about this review concern.

## Steps

When no question follows this paste, explain this review concern.

1. Resolve the pinned SHAs.
   Run `git rev-parse --verify 83108ffba0a5de51932e747fd42ce701235a5393` and `git rev-parse --verify 45e1ffb0c8d69a290c139003e4dae83f824285fd` in this repository.
   Done when both objects exist.

2. Load the hunks.
   A hunk ref is a pointer into the live git diff at the pinned SHAs.
   For each hunk ref, run `git diff --find-renames 83108ffba0a5de51932e747fd42ce701235a5393 45e1ffb0c8d69a290c139003e4dae83f824285fd -- <path>` and keep the hunk whose header matches the @@ range.
   Done when every hunk ref has a matching live hunk.

3. Answer from live git.
   Read those hunks. Use the why and the what as interpretation. Live git wins when they disagree.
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

Review concern 01 of 03: Parse repeatable show targets into ShowRequest (`cli-arg-parsing`)

The what:

Replaces optional `batch`/`hunk`/`file` fields with the discriminated `ShowRequest` union (`batch` or non-empty ordered `targets`), rejects mixing `--batch` with `--hunk`/`--file`, keeps single-value flags rejecting repeats, and updates `USAGE`.

Attention (contract):
`parseArgv` now rejects `show` with no selector and `--batch` combined with `--hunk`/`--file` at parse time, and `parseCommand` returns per-command runtime shapes matching `CommandRequest`. Single-value flags (`--base`, `--head`, `--batch`, `--data`, `--out`, `--port`) still reject duplicates.

Hunk refs for this concern:
- src/cli/args.ts
- src/cli/args.test.ts