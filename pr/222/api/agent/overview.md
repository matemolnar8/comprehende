Answer questions about this git change.

## Steps

When no question follows this paste, explain this change.

1. Resolve the pinned SHAs.
   Run `git rev-parse --verify 818e31a91156cc43fc01b73dd487a58c2ef4c2eb` and `git rev-parse --verify adbab7b953df004fa35cea58892397c964dee7d0` in this repository.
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

head               adbab7b953df004fa35cea58892397c964dee7d0

Named refs at pin: origin/main ... HEAD

Read the diff:

git diff --find-renames 818e31a91156cc43fc01b73dd487a58c2ef4c2eb adbab7b953df004fa35cea58892397c964dee7d0

Commits:
- adbab7b9 CLI: reject a repeated flag instead of keeping the first

Sources:
- commit CLI: reject a repeated flag instead of keeping the first

The title:

CLI: reject a repeated flag instead of keeping the first

The what (trivial):

The CLI fails on a repeated value flag instead of keeping the first value.

Things to check:
- The refresh reference now says each `show` takes one `--hunk`, but step 3 of `skills-next/comprehende/SKILL.md` at head still says "`show` reads only its first `--hunk`". With this change `show` fails on a second `--hunk`, so that sentence is no longer true; no source says why it stays.

## Review concerns

### 01 Repeated flag is an error (`parser`)

`parseFlags` in `args.ts` throws an `ArgError` when a value flag repeats, and `args.test.ts` checks the message.

Attention (contract):
The check covers every value flag of every command, not only `--hunk` and `--file`. `digest --base a --base b` read `a` before; now it exits with "--base given more than once. Run digest once per --base." A repeated `--open` takes the boolean branch and still passes.

[groups/parser.md](groups/parser.md)

### 02 Refresh reference wording (`refresh-doc`)

Both copies of `references/refresh.md` say each `show` takes one `--hunk`. Read the `skills-next` copy; the `.agents` copy is the `pnpm sync:skill` output and repeats it.

Depends on:
- 01 Repeated flag is an error (`parser`)

[groups/refresh-doc.md](groups/refresh-doc.md)