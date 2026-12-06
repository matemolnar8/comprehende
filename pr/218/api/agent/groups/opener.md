Answer questions about this review concern.

## Steps

When no question follows this paste, explain this review concern.

1. Resolve the pinned SHAs.
   Run `git rev-parse --verify 818e31a91156cc43fc01b73dd487a58c2ef4c2eb` and `git rev-parse --verify 8e3865c030bed9d378b66c0892313a33d996c302` in this repository.
   Done when both objects exist.

2. Load the hunks.
   A hunk ref is a pointer into the live git diff at the pinned SHAs.
   For each hunk ref, run `git diff --find-renames 818e31a91156cc43fc01b73dd487a58c2ef4c2eb 8e3865c030bed9d378b66c0892313a33d996c302 -- <path>` and keep the hunk whose header matches the @@ range.
   Done when every hunk ref has a matching live hunk.

3. Answer from live git.
   Read those hunks. Use the why and the what as interpretation. Live git wins when they disagree.
   When you show code, quote the live git lines.
   Done when the answer quotes the live code.

## Pin

Repository: comprehende
Origin: git@github.com:matemolnar8/comprehende.git

base (merge-base)  818e31a91156cc43fc01b73dd487a58c2ef4c2eb

head               8e3865c030bed9d378b66c0892313a33d996c302

Named refs at pin: origin/main ... origin/t3/serve-survive-restarts

Read the diff:

git diff --find-renames 818e31a91156cc43fc01b73dd487a58c2ef4c2eb 8e3865c030bed9d378b66c0892313a33d996c302

Review concern 03 of 03: Opener failure message (`opener`)

Part: Opener failure

The why:

Before this change, a missing opener such as `xdg-open` crashed `serve --open`, as the [commit](source:s2) says.

The what:

`openUrl` listens for the opener's `error` and non-zero `exit` and prints `could not open a browser (<command>); open <url>` to stderr.

Hunk refs for this concern:
- src/cli/main.ts@190+193