Answer questions about this review concern.

## Steps

When no question follows this paste, explain this review concern.

1. Resolve the pinned SHAs.
   Run `git rev-parse --verify 818e31a91156cc43fc01b73dd487a58c2ef4c2eb` and `git rev-parse --verify 9a9a452700d56a0379756ed175d80d33aa6dae54` in this repository.
   Done when both objects exist.

2. Load the hunks.
   A hunk ref is a pointer into the live git diff at the pinned SHAs.
   For each hunk ref, run `git diff --find-renames 818e31a91156cc43fc01b73dd487a58c2ef4c2eb 9a9a452700d56a0379756ed175d80d33aa6dae54 -- <path>` and keep the hunk whose header matches the @@ range.
   Done when every hunk ref has a matching live hunk.

3. Answer from live git.
   Read those hunks. Use the why and the what as interpretation. Live git wins when they disagree.
   When you show code, quote the live git lines.
   Done when the answer quotes the live code.

## Pin

Repository: comprehende
Origin: git@github.com:matemolnar8/comprehende.git

base (merge-base)  818e31a91156cc43fc01b73dd487a58c2ef4c2eb

head               9a9a452700d56a0379756ed175d80d33aa6dae54

Named refs at pin: origin/main ... origin/t3/cli-reject-repeated-flags

Read the diff:

git diff --find-renames 818e31a91156cc43fc01b73dd487a58c2ef4c2eb 9a9a452700d56a0379756ed175d80d33aa6dae54

Review concern 01 of 02: Repeated flag is an error (`parser`)

The what:

`parseFlags` in `args.ts` throws an `ArgError` when a value flag repeats, and `args.test.ts` checks the message.

Attention (contract):
The check covers every value flag of every command, not only `--hunk` and `--file`. `digest --base a --base b` read `a` before; now it exits with "--base given more than once. Give one --base per digest call." A repeated `--open` takes the boolean branch and still passes.

Hunk refs for this concern:
- src/cli/args.ts
- src/cli/args.test.ts