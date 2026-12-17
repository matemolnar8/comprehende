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

Named refs at pin: origin/main ... origin/t3/halve-skill-code-length

Read the diff:

git diff --find-renames 48139876b4b575d08688c0b0eb621d124ffc153a e19d671fe9e68aa7e7ee892a6a9ad159d40eecec

Review concern 09 of 13: Replace UI providers with ReviewProvider and stores (`ui-state-and-stores`)

Part: Codebase

The what:

Introduces `persistedStore` in `storage.ts` and memoized `ReviewProvider` in `review-ctx.tsx`, consolidating four preference providers and theme/font/markdown-view modules into `theme.ts`, `agent-targets.ts`, and `review-comments.ts`. `main.tsx` drops `ThemeProvider` and `MonoFontProvider`, while `App.tsx` mounts root-only sync effects.

Attention (contract):
`ThemeProvider` and `MonoFontProvider` are deleted from `src/ui/main.tsx` in favor of module-level `persistedStore` singletons and root-only `useSyncThemeEffect`/`useSyncMonoFontEffect` hooks called in `src/ui/App.tsx`. Any standalone UI entry or test that uses `useTheme` or `useMonoFont` without those root effects updates `localStorage` without updating `document.documentElement`, and `persistedStore` caches its initial `localStorage` read for the module's lifetime. Decide whether that lifecycle contract fits every UI entrypoint.

Depends on:
- 04 Consolidate schema parsers and metadata (`schema-consolidation`)

Hunk refs for this concern:
- src/ui/lib/storage.ts
- src/ui/lib/review-ctx.tsx
- src/ui/lib/theme.ts
- src/ui/lib/ThemeProvider.tsx
- src/ui/lib/MonoFontProvider.tsx
- src/ui/lib/custom-theme.ts
- src/ui/lib/custom-theme.test.ts
- src/ui/lib/mono-font.ts
- src/ui/lib/mono-font.test.ts
- src/ui/lib/markdown-view.ts
- src/ui/lib/syntax-theme.ts
- src/ui/lib/syntax-theme.test.ts
- src/ui/lib/AgentTargetProvider.tsx
- src/ui/lib/agent-prompt.ts
- src/ui/lib/agent-targets.ts
- src/ui/lib/ReviewCommentsProvider.tsx
- src/ui/lib/review-comments.ts
- src/ui/main.tsx
- src/ui/App.tsx
- src/ui/api.ts
- src/ui/tsconfig.app.json