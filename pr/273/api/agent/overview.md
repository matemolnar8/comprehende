Answer questions about this git change.

## Steps

When no question follows this paste, explain this change.

1. Resolve the pinned SHAs.
   Run `git rev-parse --verify 2d90517e0ff1c7c71c08c610c6c61d997102027b` and `git rev-parse --verify 5a6403c6e0084a7db032d70e8e63ab1ef156375c` in this repository.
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

base (merge-base)  2d90517e0ff1c7c71c08c610c6c61d997102027b

head               5a6403c6e0084a7db032d70e8e63ab1ef156375c

Named refs at pin: origin/main ... perf/fast-pack-smoke

Read the diff:

git diff --find-renames 2d90517e0ff1c7c71c08c610c6c61d997102027b 5a6403c6e0084a7db032d70e8e63ab1ef156375c

Commits:
- 5a6403c6 fix(pack-smoke): settle concurrent tasks before cleanup and skip src/node_modules mtime
- 2a92b753 refactor(pack): include directory mtimes in build freshness check
- 33998067 Merge remote-tracking branch 'origin/main' into perf/fast-pack-smoke
- c4190aef perf(pack): skip fresh prepack build and parallelize pack:smoke checks

The title:

Skip fresh prepack rebuilds and parallelize pack:smoke checks

The why:

pnpm pack:smoke ran in release/verification chains and CI check jobs, repeating full builds and sequential CLI invocations.

The what (small):

Cuts pnpm pack:smoke from 5.68s to 2.34s by skipping redundant prepack builds when dist/ is fresh, using gzip level 1, and overlapping independent pack/install/smoke steps safely.

## Review concerns

### 01 Fresh-build pack skip and settled parallel CLI assertions (`pack-smoke-perf`)

Verifies dist/ sentinels, HTML asset refs, src/ (skipping node_modules), and root build inputs before skipping prepack (streaming build output when stale), packs at gzip level 1, and wraps every parallel check group in settleAll so comprehende serve always exits before temp-dir cleanup.

[groups/pack-smoke-perf.md](groups/pack-smoke-perf.md)