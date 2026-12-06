Answer questions about this review concern.

## Steps

When no question follows this paste, explain this review concern.

1. Resolve the pinned SHAs.
   Run `git rev-parse --verify 1b94aabd2089dbb006b1c2e88631b77bd0a51bba` and `git rev-parse --verify 102ae6d535b0b8aaca64e24ccff2014320b20aac` in this repository.
   Done when both objects exist.

2. Load the hunks.
   A hunk ref is a pointer into the live git diff at the pinned SHAs.
   For each hunk ref, run `git diff --find-renames 1b94aabd2089dbb006b1c2e88631b77bd0a51bba 102ae6d535b0b8aaca64e24ccff2014320b20aac -- <path>` and keep the hunk whose header matches the @@ range.
   Done when every hunk ref has a matching live hunk.

3. Answer from live git.
   Read those hunks. Use the why and the what as interpretation. Live git wins when they disagree.
   When you show code, quote the live git lines.
   Done when the answer quotes the live code.

## Pin

Repository: comprehende
Origin: git@github.com:matemolnar8/comprehende.git

base (merge-base)  1b94aabd2089dbb006b1c2e88631b77bd0a51bba

head               102ae6d535b0b8aaca64e24ccff2014320b20aac

Named refs at pin: origin/main ... HEAD

Read the diff:

git diff --find-renames 1b94aabd2089dbb006b1c2e88631b77bd0a51bba 102ae6d535b0b8aaca64e24ccff2014320b20aac

Review concern 02 of 05: Playwright test suite and CI job (`suite`)

Part: Browser suite

The what:

Swaps `playwright` for `@playwright/test`, serves the built fixture with a project theme via `global-setup.ts`, runs 12 behavioral tests in Chromium and WebKit (`ui.spec.ts`), and adds the release-gating `ui` CI job with failure artifact uploads.

Attention (tradeoff):
`publish` now needs both `check` and `ui`, with no CI retries, so a flaky browser test or golden mismatch blocks npm publish until fixed. The gain is that UI regressions cannot hide behind retries or ship unnoticed.

Depends on:
- 01 Deterministic fixture shapes that broke the UI (`fixture`)

Hunk refs for this concern:
- playwright.config.ts
- scripts/ui-browser/global-setup.ts
- scripts/ui-browser/helpers.ts
- scripts/ui-browser/ui.spec.ts
- scripts/ui-browser/tsconfig.json
- package.json
- .github/workflows/ci.yml
- .gitignore
- tsconfig.json
- src/test/png.ts
- src/test/png.test.ts
- AGENTS.md
- CONTRIBUTING.md@72+72