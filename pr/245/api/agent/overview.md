Answer questions about this git change.

## Steps

When no question follows this paste, explain this change.

1. Resolve the pinned SHAs.
   Run `git rev-parse --verify c3ec8612d0896862f04f0543ec82a3217a70d58b` and `git rev-parse --verify aa58feb557a857ae03cfe3b64088d61f2b3ea621` in this repository.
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

base (merge-base)  c3ec8612d0896862f04f0543ec82a3217a70d58b

head               aa58feb557a857ae03cfe3b64088d61f2b3ea621

Named refs at pin: c3ec8612 ... HEAD

Read the diff:

git diff --find-renames c3ec8612d0896862f04f0543ec82a3217a70d58b aa58feb557a857ae03cfe3b64088d61f2b3ea621

Commits:
- aa58feb5 Export pack-smoke site outside temporary git work tree
- f337a0f1 Address PR-8 review findings: tighten pair stems, drop dead dependsOn branch, use realpathSync.native
- 239ad962 chore: CLI and eval housekeeping fixes

The title:

CLI and eval housekeeping quick wins

The what (medium):

Hardens git execution, default base resolution, empty-diff and export path guards, refreshed `serve` URLs, `pairs with` digest hints, and eval checks.

## Review concerns

### 01 Harden git prompts, default base fallback, empty-diff, export guard, and serve URL (`git-and-cli-guards`)

Sets `GIT_TERMINAL_PROMPT=0` on all git subprocesses, falls back to `origin/main|master|trunk` in `defaultBaseRef`, rejects empty committed diffs in `cmdPregroup` with an uncommitted-file count, blocks `exportStaticSite` inside the work tree via `realpathSync.native`, and appends `/#changes` in `serve` when `previous` is set.

[groups/git-and-cli-guards.md](groups/git-and-cli-guards.md)

### 02 Suppress phantom pairs-with hints and align eval prose checks (`digest-pairs-and-eval-cleanup`)

Restricts `pairs with` in `src/review/digest.ts` to matching non-test code stems (excluding `docs`, `generated`, and multi-dot siblings like `.module.css`) and removes the dead `crossPartDependsOn` check and display branch while allowing one-file summaries past two sentences in `scripts/eval/checks.ts`.

[groups/digest-pairs-and-eval-cleanup.md](groups/digest-pairs-and-eval-cleanup.md)