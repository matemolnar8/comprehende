Answer questions about this review concern.

## Steps

When no question follows this paste, explain this review concern.

1. Resolve the pinned SHAs.
   Run `git rev-parse --verify 48139876b4b575d08688c0b0eb621d124ffc153a` and `git rev-parse --verify e19d671fe9e68aa7e7ee892a6a9ad159d40eecec` in this repository.
   Done when both objects exist.

2. Load the hunks.
   A hunk ref is a pointer into the live git diff at the pinned SHAs.
   For each hunk ref, run `git diff --find-renames 48139876b4b575d08688c0b0eb621d124ffc153a e19d671fe9e68aa7e7ee892a6a9ad159d40eecec -- <path>` and keep the hunk whose header matches the @@ range.
   Done when every hunk ref has a matching live hunk.

3. Answer from live git.
   Read those hunks. Use the why and the what as interpretation. Live git wins when they disagree.
   When you show code, quote the live git lines.
   Done when the answer quotes the live code.

## Pin

Repository: comprehende
Origin: git@github.com:matemolnar8/comprehende.git

base (merge-base)  48139876b4b575d08688c0b0eb621d124ffc153a

head               e19d671fe9e68aa7e7ee892a6a9ad159d40eecec

Named refs at pin: origin/main ... HEAD

Read the diff:

git diff --find-renames 48139876b4b575d08688c0b0eb621d124ffc153a e19d671fe9e68aa7e7ee892a6a9ad159d40eecec

Review concern 08 of 11: API, CLI, HTTP server, and test repos (`api-cli-server`)

Part: codebase

The what:

Simplifies API payload assembly, table-driven CLI argument parsing, loopback HTTP serving, and fixture repo builders while keeping all CLI flags, payloads, and exit codes unchanged.

Depends on:
- 07 Review digest, show, batch, and refresh (`review-layer`)

Hunk refs for this concern:
- src/api/agent-md.ts
- src/api/changes.test.ts
- src/api/changes.ts
- src/api/error.ts
- src/api/export.test.ts
- src/api/image.test.ts
- src/api/live.ts
- src/api/lockfile.test.ts
- src/api/markdown.ts
- src/api/paths.ts
- src/api/shiki-langs.test.ts
- src/api/shiki-langs.ts
- src/api/snapshot.ts
- src/api/theme.ts
- src/api/types.ts
- src/cli/args.ts
- src/cli/commands.test.ts
- src/cli/commands.ts
- src/cli/main.ts
- src/server/http.test.ts
- src/server/http.ts
- src/package-root.ts
- src/test/covering-document.ts
- src/test/covering-document.test.ts
- src/test/example-repo.ts
- src/test/image-repo.ts
- src/test/init-repo.ts
- src/test/lockfile-repo.ts