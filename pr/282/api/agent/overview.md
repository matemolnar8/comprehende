Answer questions about this git change.

## Steps

When no question follows this paste, explain this change.

1. Resolve the pinned SHAs.
   Run `git rev-parse --verify 2d90517e0ff1c7c71c08c610c6c61d997102027b` and `git rev-parse --verify 3c1090501d2c3a9b05fe344bb25fe10fc044b337` in this repository.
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

base (merge-base)  2d90517e0ff1c7c71c08c610c6c61d997102027b

head               3c1090501d2c3a9b05fe344bb25fe10fc044b337

Named refs at pin: origin/main ... t3/ci-headless-shell-only

Read the diff:

git diff --find-renames 2d90517e0ff1c7c71c08c610c6c61d997102027b 3c1090501d2c3a9b05fe344bb25fe10fc044b337

Commits:
- 3c109050 docs: say how to install the browser for headed UI tests
- 1c454d24 Merge remote-tracking branch 'origin/main' into t3/ci-headless-shell-only
- a5d34adf ci: install only the headless browser the UI tests use

Sources:
- pr PR #282
  https://github.com/matemolnar8/comprehende/pull/282

The title:

Install only the headless browser for UI tests

The what (trivial):

CI and the setup docs install only the Chromium headless shell.

## Review concerns

### 01 Headless shell only (`headless`)

`--only-shell` drops the full Chromium download, which no test starts. A headed run, such as `--headed`, needs the install without that flag.

[groups/headless.md](groups/headless.md)