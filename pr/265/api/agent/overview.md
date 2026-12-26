Answer questions about this git change.

## Steps

When no question follows this paste, explain this change.

1. Resolve the pinned SHAs.
   Run `git rev-parse --verify 636e1c670bfedc1adeff5127431427f8bfdaf908` and `git rev-parse --verify c56e47c6c59fab67bb57509de4438350692fdac7` in this repository.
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

base (merge-base)  636e1c670bfedc1adeff5127431427f8bfdaf908

head               c56e47c6c59fab67bb57509de4438350692fdac7

Named refs at pin: origin/main ... HEAD

Read the diff:

git diff --find-renames 636e1c670bfedc1adeff5127431427f8bfdaf908 c56e47c6c59fab67bb57509de4438350692fdac7

Commits:
- c56e47c6 Merge remote-tracking branch 'origin/main' into t3/issue-264-stale-files-after-refresh
- 2b46c3b9 fix(ui): revalidate static review payloads on refresh and reload

Sources:
- ticket #264 Refreshing a hosted review required a hard reload to see updated files.
  https://github.com/matemolnar8/comprehende/issues/264

The title:

Revalidate static review payloads on refresh and reload

The why:

Hosted static exports (such as GitHub Pages with Cache-Control: max-age=600) served stale files after a review refresh until a hard reload ([issue #264](source:s1)).

The what (medium):

Revalidates API JSON and image fetches with cache: no-cache, reloads open groups and Inspector views in place on Refresh, and adds a max-age=600 Playwright regression test.

## Review concerns

### 01 API revalidation and in-place group refresh (`revalidation-and-refresh`)

Adds cache: no-cache to JSON fetches and updates App Refresh to fetch review and open-group hunks atomically before committing so scroll and unsaved drafts stay intact.

Attention (contract):
In-app Refresh now awaits fetchHunks(nextKey) before committing when the selected group stays the same, keeping HunkView mounted and propagating refreshId through ReviewCtx instead of unmounting the group. Switching groups while a refresh is in flight guards against stale overwrites with loadSeqRef and selectionRef. Confirm keeping live serve's startup SHA pinning in src/server/http.ts unchanged matches expectations.

[groups/revalidation-and-refresh.md](groups/revalidation-and-refresh.md)

### 02 Image loader revalidation and Markdown/Inspector routing (`image-revalidation`)

Revalidates image fetches with cache: no-cache, keeps loaded images visible while revalidating via entry.stale, keys pixel diffs by per-load object URLs, and routes Inspector and Markdown repo images through useImage.

Attention (tradeoff):
invalidateImages marks mounted entries stale instead of clearing their blob URLs so Refresh does not blank or collapse images, while keying queuePixelDiff on LoadedImage.src prevents a fast base 304 from caching a diff against a still-stale head blob. Old object URLs are revoked asynchronously after React swaps to the new blob.

Depends on:
- 01 API revalidation and in-place group refresh (`revalidation-and-refresh`)

[groups/image-revalidation.md](groups/image-revalidation.md)

### 03 Static max-age=600 refresh regression test (`refresh-e2e-test`)

Adds an end-to-end Playwright test serving three exported revisions under Cache-Control: max-age=600 with content-hashed ETags to verify Refresh, reload, 304 revalidation, Pixel diff updates, Inspector refresh, and scroll/draft preservation.

Depends on:
- 01 API revalidation and in-place group refresh (`revalidation-and-refresh`)
- 02 Image loader revalidation and Markdown/Inspector routing (`image-revalidation`)

[groups/refresh-e2e-test.md](groups/refresh-e2e-test.md)