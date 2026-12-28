# Contributing

## Develop

This repo uses [Vite+](https://viteplus.dev/). Install the global `vp` command once:

```sh
curl -fsSL https://vite.plus | bash
```

On Windows, run `irm https://vite.plus/ps1 | iex`. See the [Vite+ guide](https://viteplus.dev/guide/) for more.

`.claude/skills` is a symlink to `.agents/skills`. On Windows, git writes it as a plain text file unless it can make symlinks. To get the link, turn on Developer Mode, run `git config core.symlinks true`, delete `.claude/skills`, and run `git checkout -- .claude/skills`.

T3 Code worktrees need `vp` too. `t3.json` runs `node scripts/setup-worktree.ts` for each new worktree. The script installs dependencies with `vp i` and links `.env` from the project root: `T3CODE_PROJECT_ROOT` when set, else the main checkout. Run it by hand in any other fresh worktree.

`pnpm build` writes `dist/cli` and `dist/ui`. `prepack` runs the build, so `pnpm pack` and `pnpm publish` always ship the UI.

`pnpm sync:skill` copies the JSON Schema into `skills-next/comprehende/`, pins `npx comprehende@<version>` there, and copies that tree to `.agents/skills/comprehende`. Agents in this checkout then use the next skill. It does not touch `skills/comprehende/`.

`pnpm dev` and `pnpm exec` run with this package as cwd, so they review this repo only. To review another project from a checkout, `cd` into it and run `node /path/to/comprehende/dist/cli/main.js` after `pnpm build`.

To use the next skill with the local CLI in any folder, install this checkout as the global skill:

```sh
pnpm dev:skill
```

It builds, copies `skills-next/comprehende/` to `~/.agents/skills/comprehende/`, and points the CLI pin at `node <checkout>/dist/cli/main.js`. Run it again after each rebuild, and after `npx skills update`, which restores the published skill.

## Serve and export

`serve` and `export` share one UI and one git payload. `serve` resolves the refs to commit SHAs at start, then builds the payloads from those objects on each request. It serves `dist/ui` from disk, so a rebuild shows on reload. A copy read at start answers for files missing on disk and for every `/assets/` name it holds, so a running `serve` survives `pnpm build`, and a page opened on the start-up build keeps loading its chunks through later builds. A page opened on a later build can still miss a lazy chunk after the next build; reload it. `export` writes the same JSON and image bytes next to the UI.

This repository publishes exports to GitHub Pages. A pull request review is at `https://matemolnar8.github.io/comprehende/pr/<number>/`, and a named site is at `https://matemolnar8.github.io/comprehende/site/<name>/`. To enable Pages, open the repo's Settings > Pages, choose Deploy from a branch, branch `gh-pages`, folder `/`. A workflow deletes sites 30 days after their last publish, except `site/presentation/`, so a merged pull request's review and screenshots stay up until then.

## Refresh

`review` and `pregroup` record the commits the refs resolved to in `source.baseSha` and `source.headSha`. `refresh` resolves the refs again and carries the groups over to them; the glossary's Refresh entry defines when a hunk counts as the same, and `skills-next/comprehende/references/refresh.md` lists what the report prints. The old document stays beside the new one as `review.<old head>.json`, and `previous` names it; `serve` and `export` load it for the What changed page. `serve` and `export` print a note when the refs no longer resolve to the recorded commits.

## Release

Edit the skill in `skills-next/comprehende/`. `npx skills add` reads `skills/comprehende/` only.

Bump `version` in `package.json` when the CLI or UI changes, then run `pnpm sync:skill` so the next skill pin matches. Pre-commit and `vp test` fail if the staged package version and the next skill pin differ. Do not bump for skill-only edits. Use the number the user names. If they name none, use the next semver: patch for fixes, minor for new features, major for breaking changes.

When the next skill should ship with `npx skills add`, run `pnpm release:skill`. It copies `skills-next/comprehende/` onto `skills/comprehende/`. Run it in the same change that publishes a new CLI, so `npx skills add` installs instructions that match the package they pin.

Before a minor release or major skill/UI change, run a quick black-box pass outside this checkout following only `README.md` against a sample repo to catch cold-user install, `--help`, or error-message rough edges.

Push to `main`. CI packs and tests the tarball on every change, and publishes the version if npm does not have it yet. Skill-only commits keep the same version, so they do not publish.

The first publish was manual (`pnpm publish --access public`) to claim the name. Later publishes use a GitHub Actions trusted publisher on npmjs.com for workflow `ci.yml`.

## Fixture

```sh
pnpm fixture
cd fixtures/repo
node ../../dist/cli/main.js serve --data ../example/review.json
```

`pnpm fixture` writes a small git repo to `fixtures/repo` (gitignored) and a refs-only `fixtures/example/review.json` with stories, attention, lookFor, and sources. The repo also holds the shapes that broke the UI before: plain PNGs that grow taller, wider, and smaller, Markdown with HTML and images, an added and a deleted file with focus ranges, and line numbers that gain a digit. Run `serve` or `export` with cwd set to `fixtures/repo`.

To export a static copy from the same cwd:

```sh
node ../../dist/cli/main.js export --data ../example/review.json --out ../../fixtures/site
```

The folder holds the UI, frozen `api/*.json` payloads, and image bytes, with no git. Any static file server can host it:

```sh
python3 -m http.server --directory ../../fixtures/site 8080
```

## UI tests and screenshots

```sh
pnpm exec playwright install chromium   # once per machine
pnpm test:ui
pnpm ui:screenshots
```

`pnpm test:ui` builds the UI, serves the fixture, and runs the `@playwright/test` suite (`e2e/*.spec.ts`) in Chromium: behavioral checks plus golden screenshot checks on Linux (skipped on macOS and Windows so OS font rendering does not clash with the Linux baselines). Its `e2e/` directory stays outside Vitest's globs, so `vp test` needs no browser. CI runs it in the `ui` job. Pass Playwright flags without `--` (for example `pnpm test:ui -g <regex>`, and on Linux `pnpm test:ui --update-snapshots`), because pnpm passes `--` through and Playwright ignores flags after `--`.

`pnpm ui:screenshots` builds the UI when `dist/` is missing or out of date (pass `--rebuild` to force one), reuses the cached `cigster-99` eval case with the review in `scripts/ui-screenshots.review.json`, and writes 10 desktop and mobile shots, four of them adding comments, to `fixtures/screenshots/` (gitignored). Pass `--out <dir>` to write them somewhere else, `--theme <file>` to serve the case with that theme file, and `--scene <name>` (repeat it, or join names with commas) to shoot only those scenes. To compare a UI change before and after, shoot the base into one folder, then run the change with `--compare <that folder>`. It exits non-zero and lists each scene whose pixels differ. Use the shots in UI PR bodies.
