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

Review concern 03 of 11: Adopt culori and pngjs codecs (`culori-pngjs-deps`)

Part: codebase

The what:

Replaces hand-rolled CSS Color 4 and WCAG luminance math in src/schema/theme.ts with culori, and replaces the hand-rolled PNG CRC32/Paeth codec in src/test/png.ts with pngjs.

Attention (contract):
Adds culori (^4.0.2) as a runtime dependency alongside zod in package.json and updates scripts/pack-smoke.ts accordingly; pngjs (^7.0.0) stays dev-only. In theme.ts, NONE_ALPHA explicitly maps CSS Color 4 `/ none` alpha to 0 because culori otherwise defaults it to 1, and png.ts pins zlib deflate defaults so fixture commit SHAs and golden screenshots stay byte-identical.

Hunk refs for this concern:
- package.json
- scripts/pack-smoke.ts
- src/schema/theme.ts
- src/schema/theme-contrast.ts
- src/schema/theme-contrast.test.ts
- src/test/png.ts