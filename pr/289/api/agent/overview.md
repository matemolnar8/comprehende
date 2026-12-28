Answer questions about this git change.

## Steps

When no question follows this paste, explain this change.

1. Resolve the pinned SHAs.
   Run `git rev-parse --verify 2d90517e0ff1c7c71c08c610c6c61d997102027b` and `git rev-parse --verify 3f6e20a415dfec6012e202f3023536854ca32460` in this repository.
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

head               3f6e20a415dfec6012e202f3023536854ca32460

Named refs at pin: 2d90517e ... perf/one-iosevka-weight

Read the diff:

git diff --find-renames 2d90517e0ff1c7c71c08c610c6c61d997102027b 3f6e20a415dfec6012e202f3023536854ca32460

Commits:
- 3f6e20a4 Merge remote-tracking branch 'origin/main' into perf/one-iosevka-weight
- 33c4b8ca perf(ui): ship one Iosevka weight and save 1 MB per export

Sources:
- pr PR #289 Measures the size saved and lists the visible change per browser.
  https://github.com/matemolnar8/comprehende/pull/289
- commit 33c4b8ca
  https://github.com/matemolnar8/comprehende/commit/33c4b8caf704a756c235f229a1b14a0fffdfa939

The title:

Save 1 MB in every export and the npm package by shipping one Iosevka weight

The why:

[PR #289](source:s1) says every export and the npm package carried a second Iosevka file of about 1 MB that was almost never used.

The what (trivial):

`main.tsx` no longer imports Iosevka weight 500, so the build ships only weight 400.

Things to check:
- [33c4b8ca](source:s2) says only headings, bold text, and table headers used the 500 file. `.prose summary` in `MarkdownDiff.module.css` also sets weight 600, and [PR #289](source:s1) lists it.

## Review concerns

### 01 Drop the 500 import (`iosevka-weight`)

Removes the `@fontsource/iosevka/500.css` import. Weight 400 stays, and IBM Plex Mono keeps both of its weights.

Attention (tradeoff):
With "Iosevka for code" on, `.prose` headings, `strong`, `th`, and `summary` ask for weight 600, and no Iosevka file has it. Chromium and Firefox took the 500 file before and take 400 now. [PR #289](source:s1) says code in H1 and H2 looks regular in Firefox. Decide if that is worth 1 MB per export.

[groups/iosevka-weight.md](groups/iosevka-weight.md)