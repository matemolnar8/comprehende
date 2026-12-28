Answer questions about this review concern.

## Steps

When no question follows this paste, explain this review concern.

1. Resolve the pinned SHAs.
   Run `git rev-parse --verify c0743b98623e30977ca9594aaffc918a803c2206` and `git rev-parse --verify a5d34adf11078a69b27cb055445f2a0e5ed0d700` in this repository.
   Done when both objects exist.

2. Load the hunks.
   A hunk ref is a pointer into the live git diff at the pinned SHAs.
   `<path>` and `<dir>/` name every change there. `<path>@<old>+<new>` names the hunk that starts at those base and head lines.
   For each hunk ref, run `git diff --find-renames c0743b98623e30977ca9594aaffc918a803c2206 a5d34adf11078a69b27cb055445f2a0e5ed0d700 -- <path>`. For a renamed file, pass the old path too.
   Done when every hunk ref has a matching live hunk.

3. Answer from live git.
   Read those hunks. Use the why and the what as interpretation. Live git wins when they disagree.
   When you show code, quote the live git lines.
   Done when the answer quotes the live code.

## Pin

Repository: comprehende
Origin: git@github.com:matemolnar8/comprehende.git

base (merge-base)  c0743b98623e30977ca9594aaffc918a803c2206

head               a5d34adf11078a69b27cb055445f2a0e5ed0d700

Named refs at pin: origin/main ... t3/ci-headless-shell-only

Read the diff:

git diff --find-renames c0743b98623e30977ca9594aaffc918a803c2206 a5d34adf11078a69b27cb055445f2a0e5ed0d700

Review concern 01 of 01: Headless shell only (`headless`)

The what:

`--only-shell` drops the full Chromium download, which no test starts. A headed run, such as `--headed`, now needs a separate `playwright install chromium`.

Hunk refs for this concern:
- CONTRIBUTING.md
- .github/workflows/ci.yml
- .github/workflows/update-ui-snapshots.yml