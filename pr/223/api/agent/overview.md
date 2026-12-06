Answer questions about this git change.

## Steps

When no question follows this paste, explain this change.

1. Resolve the pinned SHAs.
   Run `git rev-parse --verify 818e31a91156cc43fc01b73dd487a58c2ef4c2eb` and `git rev-parse --verify 3ef88cde6630166a8011456cf183a54ed968a1b3` in this repository.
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

head               3ef88cde6630166a8011456cf183a54ed968a1b3

Named refs at pin: origin/main ... origin/t3/add-ui-browser-tests-fixtures

Read the diff:

git diff --find-renames 818e31a91156cc43fc01b73dd487a58c2ef4c2eb 3ef88cde6630166a8011456cf183a54ed968a1b3

Commits:
- 3ef88cde Screenshots: refuse a --compare folder inside --out; tidy test:ui checks
- 380f1b23 CI: a release waits for the browser suite
- c7111f0d UI: reduced motion no longer flashes the built-in theme
- e68b916b Docs: UI changes run pnpm test:ui
- 0882559c UI tests: drive the fixture in Chromium and WebKit
- 7e21249e Screenshots: --scene and --compare; accept pnpm's --; no stray server
- b90634c3 Fixture: images that change size, HTML in Markdown, a deleted file

Sources:
- transcript Claude Code session · Dec 6 UI bugs found by hand after agents said done.

The title:

UI tests: a browser suite for bugs found by hand

The why:

In past sessions [the owner found UI bugs](source:s1) after the agent said the work was done.

The what (medium):

Adds `pnpm test:ui` in Chromium and WebKit with fixture shapes, screenshot scene and compare flags, and a reduced-motion theme fix.

## Review concerns

### 01 Fixture shapes that broke the UI (`fixture`)

The example repo gains resized PNGs, a Markdown guide with HTML and images, and a deleted file, and the mixed review groups them.

[groups/fixture.md](groups/fixture.md)

### 02 Browser suite and CI job (`suite`)

`scripts/ui-browser/run.ts` serves the fixture with a project theme and runs 12 tests per engine; the new `ui` CI job runs it and `publish` waits for it.

Attention (tradeoff):
`publish` now needs both `check` and `ui`, so a release from `main` waits for Chromium and WebKit. A flaky browser test blocks the npm publish until a rerun passes. The gain is that a UI regression the suite catches cannot ship.

Depends on:
- 01 Fixture shapes that broke the UI (`fixture`)

[groups/suite.md](groups/suite.md)

### 03 Screenshot scenes and compare (`screenshots`)

`ui:screenshots` gains `--scene` and `--compare`, accepts pnpm's `--`, and launches the browser before it starts the server.

[groups/screenshots.md](groups/screenshots.md)

### 04 Reduced motion theme flash (`motion`)

Under `prefers-reduced-motion`, `transition-duration` is `0s` instead of `0.01ms` on every element. With `transition-property` at its default `all`, the old value let the body paint the built-in colours for one frame before the project theme.

Attention (product):
This is the one change to shipped UI code in a test-tooling branch. Users with reduced motion now get no transitions at all, where before every transition ran for 0.01ms. The suite's first-paint test covers both motion settings.

[groups/motion.md](groups/motion.md)