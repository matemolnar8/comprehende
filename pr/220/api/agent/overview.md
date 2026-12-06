Answer questions about this git change.

## Steps

When no question follows this paste, explain this change.

1. Resolve the pinned SHAs.
   Run `git rev-parse --verify 818e31a91156cc43fc01b73dd487a58c2ef4c2eb` and `git rev-parse --verify 8ee6c5764ca31c385342e47ab0320df853f3bb62` in this repository.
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

head               8ee6c5764ca31c385342e47ab0320df853f3bb62

Named refs at pin: origin/main ... 8ee6c5764ca31c385342e47ab0320df853f3bb62

Read the diff:

git diff --find-renames 818e31a91156cc43fc01b73dd487a58c2ef4c2eb 8ee6c5764ca31c385342e47ab0320df853f3bb62

Commits:
- 8ee6c576 CI: retry the npx check itself instead of npm view
- 82a895c8 CI: check that a published version installs and runs

Sources:
- commit CI: check that a published version installs and runs
- commit CI: retry the npx check itself instead of npm view

The title:

CI: check that a published version installs and runs

The what (trivial):

The publish job waits for npm to serve the new version, then runs it.

## Review concerns

### 01 Post-publish npm check (`publish-check`)

After `npm publish`, the `publish` job retries `npx comprehende@<version> --version` until it prints that version, and fails with an error line after 5 minutes.

Attention (tradeoff):
The loop retries 30 times, 10 s apart, so a broken package fails the job only after 5 minutes. A rerun of that job then sees the version on npm, exits 0 at the "already on npm" check, and skips this check. The red first run is the only signal.

[groups/publish-check.md](groups/publish-check.md)