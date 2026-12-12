Answer questions about this review concern.

## Steps

When no question follows this paste, explain this review concern.

1. Resolve the pinned SHAs.
   Run `git rev-parse --verify c3ec8612d0896862f04f0543ec82a3217a70d58b` and `git rev-parse --verify aa58feb557a857ae03cfe3b64088d61f2b3ea621` in this repository.
   Done when both objects exist.

2. Load the hunks.
   A hunk ref is a pointer into the live git diff at the pinned SHAs.
   For each hunk ref, run `git diff --find-renames c3ec8612d0896862f04f0543ec82a3217a70d58b aa58feb557a857ae03cfe3b64088d61f2b3ea621 -- <path>` and keep the hunk whose header matches the @@ range.
   Done when every hunk ref has a matching live hunk.

3. Answer from live git.
   Read those hunks. Use the why and the what as interpretation. Live git wins when they disagree.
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

Review concern 01 of 02: Harden git prompts, default base fallback, empty-diff, export guard, and serve URL (`git-and-cli-guards`)

The why:

Agents hit avoidable hangs, missing local default branches, silent empty pregroups, accidental in-repo exports, and plain URLs after refresh.

The what:

Sets `GIT_TERMINAL_PROMPT=0` on all git subprocesses, falls back to `origin/main|master|trunk` in `defaultBaseRef`, rejects empty committed diffs in `cmdPregroup` with an uncommitted-file count, blocks `exportStaticSite` inside the work tree via `realpathSync.native`, and appends `/#changes` in `serve` when `previous` is set.

Hunk refs for this concern:
- src/git/exec.ts
- src/git/exec.test.ts
- src/git/repo.ts
- src/git/repo.test.ts
- src/cli/commands.ts
- src/cli/commands.test.ts
- src/cli/main.ts
- src/api/snapshot.ts
- src/api/export.test.ts
- scripts/pack-smoke.ts