# Comprehende

This is a tool that helps us, humans understand (comprehend) AI code changes, such as PR diffs, or per-turn changes, or any diff that we define. Reading PR diffs line by line, in alphabetical order never made sense, and it's time we do something about it, provide us with a way of reviewing code changes in a scalable, easy to digest form, without losing on fidelity.

## Background

AI agents write more code than humans can review line by line. This tool moves review from cognitive surrender to cognitive offloading. The [glossary](./docs/glossary.md) defines both. The full argument is in the README.

## What the tool is

It's a review assistant tool, which users can run as a skill (invoked using slash command). This will take a diff (PR, turn diff, or anything needing a review), analyze it, find review groups and visualize them on a web UI.

### Goals

- 100% accuracy: live git wins. The review document is interpretation only.
- Easy on the eyes, easy to read
- Allow drilling down to full files instead of the diff, git blames, commit messages, branches, and the sources the skill read
- Useful summaries of the issues and other sources.
- UI is always the same, not generated on the fly. Only the data changes.
- Works locally, no need for hosted services, deployed packages
- Simple easy-to-understand wording throughout the UI and in the generated answers, using ASD-STE100 Simplified Technical English

## Glossary

Read [docs/glossary.md](./docs/glossary.md) before editing the skill, the schema, the review code, or UI copy.

When this file speaks, it uses these words:

- `you` means the agent that reads this file and changes the code.
- `we` means Máté and the people who build Comprehende.
- `user` means the person who runs Comprehende to review a change.
- `agent` means the coding agent whose change is under review. In some cases that also means you.

The rest of this file gives good defaults, not hard rules. The developer's choice wins over any rule here. If a rule fights the task in front of you, say so loudly and get a human sign-off before you break it.

## How it works

`pregroup` indexes `base...head` and writes a covering draft `review.json`: one group per repeated change, one for mechanical files, and one for the rest, with stub prose and hunk refs. The skill reads the change with `digest` and `show`, regroups the draft, and fills interpretation only. `validate` checks the schema, refs, coverage, and citations. `serve` and `export` share one UI and one git payload. Live git wins.

## Where code lives

- `skills-next/comprehende/` - skill source. The only skill text you edit.
- `.agents/skills/` - skills for agents that work in this repo. `.claude/skills` is a symlink to it, because Claude Code does not read `.agents/skills`.
- `src/schema/` - review document schema. The source of truth. Parse at the boundary, infer inside.
- `src/review/` - review-document logic behind the commands. `pregroup` lives in `src/cli/commands.ts`.
- `src/api/` - UI payloads. A new review field passes through here.
- `src/cli/`, `src/server/`, `src/git/` - CLI, serve/export server, live git reads.
- `src/ui/` - fixed UI. Only the data changes.
- `eval/cases/`, `scripts/eval/` - eval cases and runner.
- `scripts/taste/` - Taste Lab: a page of blind duels between eval runs, and the code that reads the answers. The `taste-lab` skill holds the loop.
- `scripts/` - dev, release, and Pages scripts.

A fresh worktree with no `node_modules` or `.env`: run `node scripts/setup-worktree.ts`.

## Project rules

Whenever you create or edit `skills-next/comprehende/SKILL.md`, or run `pnpm release:skill` or `pnpm sync:skill`, read and follow the `writing-for-agents` skill first.

The skill reviews any git repository. Write its rules so they fit any diff. Keep this repo's layers, modules, and product out of those examples.

Component look lives on the component. Tailwind first. If a bit of CSS is required, colocate it with that component using a CSS module. A component must not import a global stylesheet. Do not add descendant selectors in `styles.css` to style markup a component already owns. `styles.css` holds globals such as variables and themes. Exception: `src/ui/lib/gap-style.ts` may use descendant selectors to style Pierre markup.

If the UI already shows the state, do not add a sentence that narrates it.

No vendor lock-in. The tool, the skills, and the scripts in this repo work with any coding agent and any model provider. Build on git, files, and plain HTML, and name a harness feature as one way among others, not the only way. T3 Code is the one harness you may assume.

Type safety helps humans and agents alike. Parse at the boundary, where the schema is the source of truth, and infer everywhere inside. If a bug could have been a type error, make it one before fixing it.

## The three ways to hurt yourself

1. **Editing generated copies.** `skills/comprehende/` and `.agents/skills/comprehende/` are outputs of `pnpm release:skill` and `pnpm sync:skill`. Never edit them by hand. After any edit under `skills-next/comprehende/`, run `pnpm sync:skill` and commit the synced copies with it; the `check:skill` pre-commit hook blocks the commit otherwise. Leave `fixtures/` output alone too.
2. **Running the full eval by habit.** Full `pnpm eval` costs money and time, and CI runs it when it matters. Default to `pnpm eval -- --tag smoke --no-graders`. Run the full suite only for a skill redesign, and only when asked.
3. **Storing patch text.** The review document holds interpretation and hunk refs, never diff content. Live git wins. Never invent a hunk ref, never paste patch text into `review.json`.

## Before calling work done

The most common defect here is a change that fixes one layer and misses the rest. Walk this list and say which entries applied:

- **Skill.** Does the rule still fit any repo, in simple words?
- **Schema.** Does `src/schema/` still accept what the skill writes?
- **Review code.** Do the commands in `src/review/` and `src/cli/commands.ts` (`review`, `pregroup`, `digest`, `show`, `validate`, `refresh`) still agree with both?
- **UI.** The UI is fixed, only data changes. Does the existing UI show the new data with no narration?
- **Eval.** Do cases under `eval/cases/` still expect the current behavior?
- **Docs.** Check whether the change makes existing guidance wrong. See Documentation below.

Adding a review-document field: `git grep -l <sibling field> -- src scripts eval skills-next docs '*.md'` lists every layer, including text-only ones such as CLI help and docs that typecheck misses. Then run `pnpm generate:schema` to rewrite `src/schema/review.schema.json`; the pre-commit hook fails without it.

## Verifying

- Smallest proof that the change works: `pnpm check:changed`. It formats and lints the files you changed (pass `--fix` to fix them), type-checks the whole project, and runs the tests that import or name a changed file. Add focused tests with `vp test run <files>` when you need more.
- Do not run repo-wide checks unless asked. No full `vp test`, no full `vp check`, no full `pnpm eval`. CI owns the full suite.
- Test observable behavior, not implementation. Do not render components to static markup to assert props, and do not add tests that only mirror the code.
- A UI change runs `pnpm test:ui`, and a UI bug you fix gets a test there (CONTRIBUTING › UI tests and screenshots). It also gets screenshots in the PR body: `pnpm ui:screenshots`. When the change shows a new review field, add it to `scripts/ui-screenshots.review.json` so the shots show it.

## Documentation

Most code changes do not need a docs change. Agents can read the code.

- `README.md` is for people who use the tool, and npm shows it on the package page. Change it when a command, install step, or other user-visible behavior changes. Development, release, and internal behavior go in `CONTRIBUTING.md`.
- `docs/` is for decisions and traps that code alone does not show: why a rule exists, what spans components, what is easy to get wrong. If reading the code answers the question, leave it out.
- Do not list every field, narrate control flow, keep file catalogs, or append PR summaries. Link to source instead of copying it.
- When a documented decision changes, rewrite or remove the old text. Do not append a second account of the new behavior.

## Plans and work artifacts

- Do not commit implementation plans, research notes, or agent scratch files. Keep temporary work outside the worktree.
- A merged PR is the implementation record. Do not keep a second checklist in the repo.

Releases happen manually. Do not change `package.json` version unless the user asks for a release. When they do, follow the Release section in [CONTRIBUTING.md](./CONTRIBUTING.md). The release commit subject is the version. The body is the release notes: every user-visible CLI, UI, and skill change since the previous version, taken from `git log <previous>..HEAD`.

## Pull requests

- Never make a PR unless the developer explicitly asks you to.
- When opening a pull request, run `pnpm build`, then follow `skills-next/comprehende/SKILL.md` (not a globally installed comprehende skill, which may lag behind it), running `node <repo>/dist/cli/main.js` where it says `npx comprehende@<version>`. Its `pregroup` writes the draft; do not paste hunk refs by hand. Export the review, put any screenshots in the export folder, and host that folder once with the pages skill. Put the printed URL in the PR body.

After a change under `skills-next/comprehende/`, `src/schema/`, or `src/review/`, run `pnpm eval -- --tag smoke --no-graders` and paste the summary lines in the PR body. It needs a logged-in `muse` CLI; on `Subscription quota exhausted`, see Muse setup in [docs/eval.md](./docs/eval.md). Exit 1 means validate broke or an expect drifted from current product. Exit 2 means the run measured less than asked: a quota or login failure, or a run that wrote no review; the run prints why. Smoke does not run graders.

A merge to `main` that touches those paths (or `scripts/eval/`, `eval/cases/`) runs the full graded suite (`.github/workflows/eval.yml`). A failed job is the regression ping. If neither Muse secret is set, the workflow skips; launch a cloud agent after the merge and run `pnpm eval`. Manual full suite is for skill redesign.

Eval commands, run times, parallel and repeated runs, debriefing a failed case, and CI artifacts: [docs/eval.md](./docs/eval.md). Read it before you run `pnpm eval`.

Judgement rules for review: [.cursor/BUGBOT.md](./.cursor/BUGBOT.md).

## Notes from Máté, the repo owner

I love to see simple code solving real, complex problems. Make every change, design, and text in that spirit. The skill is reviewed and adjusted by me manually, but write it with these principles in mind too.

I don't want this project to get overly complicated. In practice this means I want to keep the code focusing on the universal Git part, not specifics of any Git forge or issue tracker - those must be handled at the skill level.

Watch out for small, quick neat wins and the attention to detail that makes people say wow, that's cool.

## Cursor Cloud specific instructions

To open the mixed fixture UI (colored Overview stories, attention, and lookFor) without writing `review.json`: run `pnpm fixture`, then the printed serve command from that cwd. The process prints the URL (`http://127.0.0.1:<port>`).

UI smoke for that fixture (`#overview` and one `#group/...`, then exit): `pnpm fixture:smoke`.
