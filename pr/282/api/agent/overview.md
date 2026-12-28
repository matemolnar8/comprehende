Answer questions about this git change.

## Steps

When no question follows this paste, explain this change.

1. Resolve the pinned SHAs.
   Run `git rev-parse --verify c0743b98623e30977ca9594aaffc918a803c2206` and `git rev-parse --verify a5d34adf11078a69b27cb055445f2a0e5ed0d700` in this repository.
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

base (merge-base)  c0743b98623e30977ca9594aaffc918a803c2206

head               a5d34adf11078a69b27cb055445f2a0e5ed0d700

Named refs at pin: origin/main ... t3/ci-headless-shell-only

Read the diff:

git diff --find-renames c0743b98623e30977ca9594aaffc918a803c2206 a5d34adf11078a69b27cb055445f2a0e5ed0d700

Commits:
- a5d34adf ci: install only the headless browser the UI tests use

The title:

Install only the headless browser for UI tests

The what (trivial):

CI and the setup docs install only the Chromium headless shell.

## Review concerns

### 01 Headless shell only (`headless`)

`--only-shell` drops the full Chromium download, which no test starts. A headed run, such as `--headed`, now needs a separate `playwright install chromium`.

[groups/headless.md](groups/headless.md)