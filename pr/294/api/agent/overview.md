Answer questions about this git change.

## Steps

When no question follows this paste, explain this change.

1. Resolve the pinned SHAs.
   Run `git rev-parse --verify a581e0585a9e1651db387419f7b626e58f0bde9a` and `git rev-parse --verify 8eb2b23145a37718cdd422fe04ab2a220370937c` in this repository.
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

base (merge-base)  a581e0585a9e1651db387419f7b626e58f0bde9a

head               8eb2b23145a37718cdd422fe04ab2a220370937c

Named refs at pin: a581e0585a9e1651db387419f7b626e58f0bde9a ... 8eb2b23145a37718cdd422fe04ab2a220370937c

Read the diff:

git diff --find-renames a581e0585a9e1651db387419f7b626e58f0bde9a 8eb2b23145a37718cdd422fe04ab2a220370937c

Commits:
- 8eb2b231 fix(ci): download actionlint from its release, with retries
- b813142b perf(ci): install the UI test browser without apt

Sources:
- pr PR #294
  https://github.com/matemolnar8/comprehende/pull/294

The title:

Stop waiting on apt before the UI tests, and retry the linter download

The why:

CI waited on Ubuntu's package servers in every run, and failed when a download script was not available ([PR #294](source:pr)).

The what (trivial):

CI installs only the UI test browser, and gets `actionlint` from its release archive with retries.

## Review concerns

### 01 Browser install without apt (`no-apt`)

Both workflows drop `--with-deps`, so `playwright install` downloads the headless shell and FFmpeg only. The `ui` job of this PR passed all 43 tests that way.

Attention (tradeoff):
The browser now depends on the libraries and fonts that `ubuntu-latest` ships. If an image drops a library, the install step stays green and `test:ui` fails with `error while loading shared libraries`. A new golden with Chinese, Japanese, Korean or Hindi text shows empty boxes until a font package is added.

[groups/no-apt.md](groups/no-apt.md)

### 02 Linter from its release (`linter-download`)

The "Lint workflows" step downloads the `actionlint` 1.7.7 archive directly. The old script downloaded the same archive after it found the OS and CPU.

[groups/linter-download.md](groups/linter-download.md)