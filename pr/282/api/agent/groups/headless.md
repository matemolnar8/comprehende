Answer questions about this review concern.

## Steps

When no question follows this paste, explain this review concern.

1. Resolve the pinned SHAs.
   Run `git rev-parse --verify 2d90517e0ff1c7c71c08c610c6c61d997102027b` and `git rev-parse --verify 3c1090501d2c3a9b05fe344bb25fe10fc044b337` in this repository.
   Done when both objects exist.

2. Load the hunks.
   A hunk ref is a pointer into the live git diff at the pinned SHAs.
   `<path>` and `<dir>/` name every change there. `<path>@<old>+<new>` names the hunk that starts at those base and head lines.
   For each hunk ref, run `git diff --find-renames 2d90517e0ff1c7c71c08c610c6c61d997102027b 3c1090501d2c3a9b05fe344bb25fe10fc044b337 -- <path>`. For a renamed file, pass the old path too.
   Done when every hunk ref has a matching live hunk.

3. Answer from live git.
   Read those hunks. Use the why and the what as interpretation. Live git wins when they disagree.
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

Review concern 01 of 01: Headless shell only (`headless`)

The what:

`--only-shell` drops the full Chromium download, which no test starts. A headed run, such as `--headed`, needs the install without that flag.

Hunk refs for this concern:
- CONTRIBUTING.md
- .github/workflows/ci.yml
- .github/workflows/update-ui-snapshots.yml