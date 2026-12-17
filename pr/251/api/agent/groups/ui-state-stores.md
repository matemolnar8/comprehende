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

Review concern 09 of 11: UI context, stores, and navigation libs (`ui-state-stores`)

Part: codebase

The what:

Introduces memoized ReviewProvider to remove deep prop drilling, unifies persisted/matchMedia stores with root-only theme and mono-font effects, and keeps focused utility modules separate.

Attention (tradeoff):
Replaces four nested React context providers (Theme, MonoFont, AgentTarget, ReviewComments) with shared external stores backed by localStorage and a single shared matchMedia subscription, syncing documentElement attributes once via root hooks in App.tsx. Consumers subscribe directly without redundant listeners per diff card.

Depends on:
- 08 API, CLI, HTTP server, and test repos (`api-cli-server`)

Hunk refs for this concern:
- src/ui/lib/review-ctx.tsx
- src/ui/lib/theme.ts
- src/ui/lib/storage.ts
- src/ui/lib/review-comments.ts
- src/ui/lib/agent-targets.ts
- src/ui/lib/viewed-files.ts
- src/ui/lib/selection.ts
- src/ui/lib/parts.ts
- src/ui/lib/claims.ts
- src/ui/lib/source-display.ts
- src/ui/lib/copy-text.ts
- src/ui/lib/narrow.ts
- src/ui/lib/wait.ts
- src/ui/lib/motion.ts
- src/ui/lib/inline-md.ts
- src/ui/lib/AgentTargetProvider.tsx
- src/ui/lib/MonoFontProvider.tsx
- src/ui/lib/ReviewCommentsProvider.tsx
- src/ui/lib/ThemeProvider.tsx
- src/ui/lib/agent-prompt.ts
- src/ui/lib/custom-theme.ts
- src/ui/lib/custom-theme.test.ts
- src/ui/lib/mono-font.ts
- src/ui/lib/mono-font.test.ts
- src/ui/lib/syntax-theme.ts
- src/ui/lib/syntax-theme.test.ts
- src/ui/lib/markdown-view.ts
- src/ui/lib/story-nav.ts
- src/ui/lib/story-nav.test.ts
- src/ui/lib/reading-progress.ts
- src/ui/lib/reading-progress.test.ts
- src/ui/lib/hyphen-runs.ts
- src/ui/lib/hyphen-runs.test.ts
- src/ui/lib/use-claim-focus.ts
- src/ui/lib/use-delayed-flag.ts
- src/ui/lib/use-viewed-files.ts
- src/ui/api.ts
- src/ui/main.tsx
- src/ui/tsconfig.app.json