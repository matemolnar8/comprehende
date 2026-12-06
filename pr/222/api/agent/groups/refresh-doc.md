Answer questions about this review concern.

## Steps

When no question follows this paste, explain this review concern.

1. Resolve the pinned SHAs.
   Run `git rev-parse --verify 818e31a91156cc43fc01b73dd487a58c2ef4c2eb` and `git rev-parse --verify adbab7b953df004fa35cea58892397c964dee7d0` in this repository.
   Done when both objects exist.

2. Load the hunks.
   A hunk ref is a pointer into the live git diff at the pinned SHAs.
   For each hunk ref, run `git diff --find-renames 818e31a91156cc43fc01b73dd487a58c2ef4c2eb adbab7b953df004fa35cea58892397c964dee7d0 -- <path>` and keep the hunk whose header matches the @@ range.
   Done when every hunk ref has a matching live hunk.

3. Answer from live git.
   Read those hunks. Use the why and the what as interpretation. Live git wins when they disagree.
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

Review concern 02 of 02: Refresh reference wording (`refresh-doc`)

The what:

Both copies of `references/refresh.md` say each `show` takes one `--hunk`. Read the `skills-next` copy; the `.agents` copy is the `pnpm sync:skill` output and repeats it.

Depends on:
- 01 Repeated flag is an error (`parser`)

Hunk refs for this concern:
- skills-next/comprehende/references/refresh.md
- .agents/skills/comprehende/references/refresh.md