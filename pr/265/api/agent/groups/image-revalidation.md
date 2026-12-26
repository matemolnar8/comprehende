Answer questions about this review concern.

## Steps

When no question follows this paste, explain this review concern.

1. Resolve the pinned SHAs.
   Run `git rev-parse --verify 636e1c670bfedc1adeff5127431427f8bfdaf908` and `git rev-parse --verify dc2d91fc445eba3020d3af9190b546b1e59c6365` in this repository.
   Done when both objects exist.

2. Load the hunks.
   A hunk ref is a pointer into the live git diff at the pinned SHAs.
   For each hunk ref, run `git diff --find-renames 636e1c670bfedc1adeff5127431427f8bfdaf908 dc2d91fc445eba3020d3af9190b546b1e59c6365 -- <path>` and keep the hunk whose header matches the @@ range.
   Done when every hunk ref has a matching live hunk.

3. Answer from live git.
   Read those hunks. Use the why and the what as interpretation. Live git wins when they disagree.
   When you show code, quote the live git lines.
   Done when the answer quotes the live code.

## Pin

Repository: comprehende
Origin: git@github.com:matemolnar8/comprehende.git

base (merge-base)  636e1c670bfedc1adeff5127431427f8bfdaf908

head               dc2d91fc445eba3020d3af9190b546b1e59c6365

Named refs at pin: origin/main ... HEAD

Read the diff:

git diff --find-renames 636e1c670bfedc1adeff5127431427f8bfdaf908 dc2d91fc445eba3020d3af9190b546b1e59c6365

Review concern 02 of 03: Image loader revalidation and Markdown/Inspector routing (`image-revalidation`)

The what:

Revalidates image fetches with cache: no-cache, keeps loaded images visible while revalidating via entry.stale (and on transient failures), keys pixel diffs by per-load object URLs, and routes Inspector and Markdown repo images through useImage.

Attention (tradeoff):
invalidateImages marks mounted entries stale instead of clearing their blob URLs so Refresh does not blank or collapse images, and transient revalidation errors keep the last good blob while 404 responses still surface errors. Keying queuePixelDiff on LoadedImage.src prevents a fast base 304 from caching a diff against a still-stale head blob.

Depends on:
- 01 API revalidation and in-place group refresh (`revalidation-and-refresh`)

Hunk refs for this concern:
- src/ui/lib/image-loader.ts
- src/ui/lib/pixel-diff.worker.ts
- src/ui/components/Inspector.tsx
- src/ui/components/MarkdownDiff.tsx