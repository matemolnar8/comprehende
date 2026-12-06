Answer questions about this git change.

## Steps

When no question follows this paste, explain this change.

1. Resolve the pinned SHAs.
   Run `git rev-parse --verify 818e31a91156cc43fc01b73dd487a58c2ef4c2eb` and `git rev-parse --verify 9a9a452700d56a0379756ed175d80d33aa6dae54` in this repository.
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

head               9a9a452700d56a0379756ed175d80d33aa6dae54

Named refs at pin: origin/main ... origin/t3/cli-reject-repeated-flags

Read the diff:

git diff --find-renames 818e31a91156cc43fc01b73dd487a58c2ef4c2eb 9a9a452700d56a0379756ed175d80d33aa6dae54

Commits:
- 9a9a4527 Skill: several show commands per shell call; error fits every flag
- 0b11e1da Skill: each show takes one --hunk
- adbab7b9 CLI: reject a repeated flag instead of keeping the first

Sources:
- commit CLI: reject a repeated flag instead of keeping the first
- commit Skill: each show takes one --hunk
- commit Skill: several show commands per shell call; error fits every flag

The title:

CLI: reject a repeated flag instead of keeping the first

The what (trivial):

The CLI fails on a repeated value flag instead of keeping the first value.

## Review concerns

### 01 Repeated flag is an error (`parser`)

`parseFlags` in `args.ts` throws an `ArgError` when a value flag repeats, and `args.test.ts` checks the message.

Attention (contract):
The check covers every value flag of every command, not only `--hunk` and `--file`. `digest --base a --base b` read `a` before; now it exits with "--base given more than once. Give one --base per digest call." A repeated `--open` takes the boolean branch and still passes.

[groups/parser.md](groups/parser.md)

### 02 Skill wording: one --hunk per show (`skill-wording`)

Step 3 of `SKILL.md` and step 3 of `references/refresh.md` drop the first-wins sentence and say several `show` commands per shell call, one `--hunk` each. Read the `skills-next` copies; the `.agents` copies are the `pnpm sync:skill` output and repeat them.

Depends on:
- 01 Repeated flag is an error (`parser`)

[groups/skill-wording.md](groups/skill-wording.md)