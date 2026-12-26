# Comprehende

[![npm](https://img.shields.io/npm/v/comprehende)](https://www.npmjs.com/package/comprehende)

Comprehende groups a git diff by review concern and shows the groups in a local web UI. Your coding agent writes the summaries. The diff always comes from git in your repository, never from the model, and the review file never stores it.

## Install

```sh
npx skills add matemolnar8/comprehende
```

Requires Node.js 24.2+ and git. Works on macOS, Linux, and Windows, with bash, zsh, or PowerShell.

## Use

Inside the repository you want to review, run `/comprehende` in your coding agent. Name what to review: a pull request, a branch, or the changes from the last turn. The agent writes a review file and prints a local URL for the UI.

To comment while you read, press the `+` beside a line of the diff (drag it to select more lines), or the comment button beside a why, a what, an attention, an agent note, or a thing to check. The comments stay in your browser, for this base and head commit. The comments button in the header lists them and sends them to your coding agent as one prompt. If the change is yours, the agent fixes them. If not, it shows them to you, then posts them where the change is under review.

When the branch gets new commits, run it again. The agent keeps the existing groups and rewrites only the ones that changed.

To give the UI your project's colours, run `/comprehende set up a theme based on this project's design language`. The agent writes `.comprehende/theme.json`. Commit it to share the theme with everyone who reviews the repository. A `~/.comprehende/theme.json` applies to every repository without one. The Display menu lists each theme file that exists and the default colours, so you can switch between them.

## Why

AI coding agents write more code than we can read line by line. Three ideas explain the risk.

Cognitive offloading means you give a tool the _how_ and keep the _why_ and the _what_. A calculator adds two numbers, but you chose the numbers and you know why you need the sum.

Cognitive surrender means you stop forming your own answer and take the tool's answer, with nothing of your own to compare it to. The calculator picks the numbers too, and you accept the result.

Comprehension debt is the gap between the code in a system and how much of it its developers and operators understand. It is like technical debt with two differences. Nobody chooses to take it on, and nobody sees it. The tests pass and the code looks clean, so nobody knows where the debt is until something breaks.

Each time we accept agent code without reading it, we surrender and the debt grows. It comes due at the worst time, during an incident or a long debug session.

Comprehende moves review from surrender back to offloading. You keep the speed of the agents and still understand what they changed.

## CLI

The skill runs these commands for you. Run them inside the repository under review.

| Command                                                                       | What it does                                                                                                                                                                                                                                     |
| ----------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `comprehende review [--base <ref>] [--head <ref>] --data <file>`              | Writes a review skeleton for `base...head` with one entry per changed file. The base defaults to `origin/HEAD`, then `main`, `master`, or `trunk`.                                                                                               |
| `comprehende digest [--base <ref>] [--head <ref>]`                            | Prints how many batches to read, a size guess, and one line per changed file: kind, hunks, and symbols. A directory of renames gets one line.                                                                                                    |
| `comprehende show --batch <n>`                                                | Prints batch n of the changed files to read, with old and new line numbers. Each batch fits one agent tool result.                                                                                                                               |
| `comprehende show --hunk <path@oldStart+newStart>`                            | Prints the patch for one or more hunks or files (`--file <path>`), with old and new line numbers. Repeat or combine flags in one call.                                                                                                           |
| `comprehende pregroup [--base <ref>] [--head <ref>] --data <file> [--digest]` | Writes a draft review that already groups repeated changes and mechanical files, with a size guess. `--digest` also prints the digest and exact Git facts, and either inlines batch 1 when small or writes numbered batch files beside `--data`. |
| `comprehende validate --data <file>`                                          | Checks the schema, that every hunk ref points into live git, that every hunk is in a group, and that every citation names a source.                                                                                                              |
| `comprehende serve --data <file>`                                             | Serves the UI on a local URL and prints it. If the port is in use, it takes the next free port.                                                                                                                                                  |
| `comprehende export --data <file> --out <dir>`                                | Writes a static copy of the UI that any static file server can host.                                                                                                                                                                             |
| `comprehende refresh --data <file>`                                           | Moves a review to new commits. Keeps unchanged hunks in their groups, puts new hunks in a draft group, and inlines new and changed hunks when they fit in one tool result.                                                                       |
| `comprehende theme`                                                           | Checks theme files for schema errors, warns about pairs below WCAG 4.5:1 contrast against the built-in defaults, and prints their paths. `serve` and `export` apply them.                                                                        |

The URL hash holds the UI location, so a shared link opens the same view in `serve` and `export`. After `refresh`, the What changed page (`#changes`, or `h`) compares the review with the old one.
