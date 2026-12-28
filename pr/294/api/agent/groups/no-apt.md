Answer questions about this review concern.

## Steps

When no question follows this paste, explain this review concern.

1. Resolve the pinned SHAs.
   Run `git rev-parse --verify a581e0585a9e1651db387419f7b626e58f0bde9a` and `git rev-parse --verify 8eb2b23145a37718cdd422fe04ab2a220370937c` in this repository.
   Done when both objects exist.

2. Load the hunks.
   A hunk ref is a pointer into the live git diff at the pinned SHAs.
   `<path>` and `<dir>/` name every change there. `<path>@<old>+<new>` names the hunk that starts at those base and head lines.
   For each hunk ref, run `git diff --find-renames a581e0585a9e1651db387419f7b626e58f0bde9a 8eb2b23145a37718cdd422fe04ab2a220370937c -- <path>`. For a renamed file, pass the old path too.
   Done when every hunk ref has a matching live hunk.

3. Answer from live git.
   Read those hunks. Use the why and the what as interpretation. Live git wins when they disagree.
   When you show code, quote the live git lines.
   Done when the answer quotes the live code.

## Pin

Repository: comprehende
Origin: git@github.com:matemolnar8/comprehende.git

base (merge-base)  a581e0585a9e1651db387419f7b626e58f0bde9a

head               8eb2b23145a37718cdd422fe04ab2a220370937c

Named refs at pin: a581e0585a9e1651db387419f7b626e58f0bde9a ... 8eb2b23145a37718cdd422fe04ab2a220370937c

Read the diff:

git diff --find-renames a581e0585a9e1651db387419f7b626e58f0bde9a 8eb2b23145a37718cdd422fe04ab2a220370937c

Review concern 01 of 02: Browser install without apt (`no-apt`)

Part: No apt

The what:

Both workflows drop `--with-deps`, so `playwright install` downloads the headless shell and FFmpeg only. The `ui` job of this PR passed all 43 tests that way.

Attention (tradeoff):
The browser now depends on the libraries and fonts that `ubuntu-latest` ships. If an image drops a library, the install step stays green and `test:ui` fails with `error while loading shared libraries`. A new golden with Chinese, Japanese, Korean or Hindi text shows empty boxes until a font package is added.

Hunk refs for this concern:
- .github/workflows/ci.yml@42+42
- .github/workflows/update-ui-snapshots.yml