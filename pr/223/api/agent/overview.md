Answer questions about this git change.

## Steps

When no question follows this paste, explain this change.

1. Resolve the pinned SHAs.
   Run `git rev-parse --verify 1b94aabd2089dbb006b1c2e88631b77bd0a51bba` and `git rev-parse --verify 902d0fa437e44aa2f5aff5dc5c76e036ce4d8060` in this repository.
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

base (merge-base)  1b94aabd2089dbb006b1c2e88631b77bd0a51bba

head               902d0fa437e44aa2f5aff5dc5c76e036ce4d8060

Named refs at pin: origin/main ... HEAD

Read the diff:

git diff --find-renames 1b94aabd2089dbb006b1c2e88631b77bd0a51bba 902d0fa437e44aa2f5aff5dc5c76e036ce4d8060

Commits:
- 902d0fa4 UI tests: move Playwright suite and golden baselines from scripts/ui-browser to e2e/
- 102ae6d5 UI tests: avoid strict-mode match on image size caption and rename commitEnv
- 6b5598aa UI tests: tighten golden pixel cap, scope to Linux, wait for Shiki tokens
- 882767eb UI tests: set navigationTimeout to 5s beside actionTimeout
- 0da567a5 UI tests: fix review findings and add golden screenshot checks
- 74ef6f53 UI tests: switch from node:test to @playwright/test
- 1b94aabd Merge pull request #228 from matemolnar8/t3/show-accept-many-flags
- 0ae78f94 Merge pull request #227 from matemolnar8/t3/group-id-slug-schema
- 8d4feb45 Merge pull request #224 from matemolnar8/t3/eval-run-guard-rails
- 47aad9d8 Merge pull request #217 from matemolnar8/t3/check-changed-whole-project
- 45e1ffb0 CLI show: polish skill wording, test --head repeat, drop unused re-export
- 11ad3205 Schema: use 'for example' in group id error message
- 82bc89bf Allow repeated --hunk and --file flags in comprehende show
- 7b80bf62 Schema: require lowercase kebab-case slugs for group ids
- 83108ffb Merge pull request #222 from matemolnar8/t3/cli-reject-repeated-flags
- 8caf41d0 Merge pull request #218 from matemolnar8/t3/serve-survive-restarts
- 9b102a73 Merge pull request #219 from matemolnar8/t3/skill-structure-checks
- 888db84d Merge pull request #220 from matemolnar8/t3/release-verify-npm
- bba233df Merge pull request #221 from matemolnar8/t3/export-decoded-group-ids
- cb781a54 Merge pull request #225 from matemolnar8/t3/docs-claim-check
- c63f900d Eval: keep infraStop in compare, stop spawning on signal, clean cliDir on error
- ee5199c4 Skill checks: guard SKILL_UPDATE_HINT shared with install-local-skill
- 5c8d19b8 Merge pull request #226 from matemolnar8/t3/trim-tests
- 3bbedd14 Tooling: check:changed searches parent directories and keeps renamed paths
- 80124a18 Eval: a muse that exits before reading the key fails its trial, not the run
- 5c5fd4a0 Export: escape * in group file names too
- cc0e02c6 Tooling: check:changed catches deletions, path-helper reads and quoted paths
- bf9518c4 Eval: type the lost-trial infraStop as InfraStop
- 8e3865c0 Serve: skip UI files a build has truncated, drop stale listen listeners
- 156a6aef Eval: a quota or login failure is a lost trial even after a review
- 3ef88cde Screenshots: refuse a --compare folder inside --out; tidy test:ui checks
- f469c027 Eval: a spent Muse window exits 2; a producer quota error stops the run even after a review
- 49c51314 Eval: a producer error is lost only when no review was checked; repeat lines name lost trials
- 8ee6c576 CI: retry the npx check itself instead of npm view
- 9a9a4527 Skill: several show commands per shell call; error fits every flag
- e79c7714 Serve: cache only start-up copies of hashed assets forever
- db136ce8 Tests: restore four guards the trim dropped
- e091681c Export: keep every group file name valid and distinct
- 0b11e1da Skill: each show takes one --hunk
- 998a5a87 Serve: serve hashed assets from the start-up copy first, start mid-build
- c771f88b Docs check: check both ends of a path:line range
- ff8bcb03 Skill checks: catch repeated step numbers and short show calls
- 3f50b2f2 Bugbot: a lost trial changes the exit code
- 15f0cc07 Eval: delete the CLI snapshot when the run throws; compare reads runs without words
- 053cbf2a Eval: stop only on a spent quota; a bare 429 gets the producer retry
- 43544ab8 Eval: count a grader that timed out as a lost trial
- 380f1b23 CI: a release waits for the browser suite
- c7111f0d UI: reduced motion no longer flashes the built-in theme
- 307cd903 Cleanup: delete dead code that only tests kept alive
- 1fe0e681 Tests: drop tests that repeat the code, the types, or another test
- e68b916b Docs: UI changes run pnpm test:ui
- 0882559c UI tests: drive the fixture in Chromium and WebKit
- 7e21249e Screenshots: --scene and --compare; accept pnpm's --; no stray server
- b90634c3 Fixture: images that change size, HTML in Markdown, a deleted file
- e744cd76 Export: keep a group id with / in one file name
- 48bcaba2 Docs: AGENTS.md names eval exit 2 for lost trials
- 05249f71 Serve: read the UI from disk, fall back to the start-up copy
- 258a3699 Serve: survive rebuilds, a taken port, and a missing browser opener
- eecb332d Docs: check paths, links and pnpm scripts our Markdown names
- 47a37182 Skill: check step refs, reference links, CLI calls and limits
- 5f0ad613 Export: write group files under their decoded ids
- addc63a8 Schema: name the questions limit QUESTIONS_MAX
- e027bfb7 Tooling: check:changed type-checks the project and runs related tests
- 82a895c8 CI: check that a published version installs and runs
- adbab7b9 CLI: reject a repeated flag instead of keeping the first
- 6ce3e268 Docs: eval exit codes, quota stop, CLI snapshot, and eval:compare
- 03d6136c Eval: add eval:compare to pool and compare two runs
- c1d7b4f5 Eval: stop on quota or login failure, count lost trials, snapshot dist

Sources:
- transcript Claude Code session · Dec 6 UI bugs found by hand after agents said done.

The title:

UI tests: a Playwright suite with golden screenshots for bugs found by hand

The why:

In past sessions [the owner found UI bugs](source:s1) after the agent said the work was done.

The what (medium):

Adds `pnpm test:ui` on `@playwright/test` under `e2e/` (12 behavioral tests in Chromium and WebKit plus 8 Linux Chromium golden screenshots), deterministic fixture shapes, screenshot scene/compare flags, and a reduced-motion theme fix.

## Review concerns

### 01 Deterministic fixture shapes that broke the UI (`fixture`)

The example repo gains resized PNGs, a Markdown guide with HTML and images, a deleted file, and pinned commit dates/identity so SHAs and git blame stamps stay identical across runs and machines.

[groups/fixture.md](groups/fixture.md)

### 02 Playwright test suite and CI job (`suite`)

Swaps `playwright` for `@playwright/test`, serves the built fixture with a project theme via `e2e/global-setup.ts`, runs 12 behavioral tests in Chromium and WebKit (`e2e/ui.spec.ts`), and adds the release-gating `ui` CI job with failure artifact uploads.

Attention (tradeoff):
`publish` now needs both `check` and `ui`, with no CI retries, so a flaky browser test or golden mismatch blocks npm publish until fixed. The gain is that UI regressions cannot hide behind retries or ship unnoticed.

Depends on:
- 01 Deterministic fixture shapes that broke the UI (`fixture`)

[groups/suite.md](groups/suite.md)

### 03 Golden screenshot regression tests (`golden-screenshots`)

Adds 8 Linux Chromium golden screenshot tests in `e2e/screenshots.spec.ts` (`maxDiffPixels: 100`, waiting for Shiki worker tokens and decoded images) covering every major UI feature.

Attention (tradeoff):
Golden baselines are Linux Chromium only (`e2e/screenshots.spec.ts` skips on macOS/Windows) so OS font rendering and macOS `⌘↵` keycap hints do not fail local runs or overwrite Linux CI baselines. Contributors on macOS rely on CI or a Linux machine to update baselines.

Depends on:
- 02 Playwright test suite and CI job (`suite`)

[groups/golden-screenshots.md](groups/golden-screenshots.md)

### 04 Screenshot scenes and compare (`screenshots`)

`ui:screenshots` switches its import to `@playwright/test`, gains `--scene` and `--compare`, accepts pnpm's `--`, and launches the browser before starting the server.

[groups/screenshots.md](groups/screenshots.md)

### 05 Reduced motion theme flash (`motion`)

Under `prefers-reduced-motion`, `transition-duration` is `0s` instead of `0.01ms` on every element. With `transition-property` at its default `all`, the old value let the body paint the built-in colours for one frame before the project theme.

Attention (product):
This is the one change to shipped UI code in a test-tooling branch. Users with reduced motion now get no transitions at all, where before every transition ran for 0.01ms. The suite's first-paint test covers both motion settings.

[groups/motion.md](groups/motion.md)