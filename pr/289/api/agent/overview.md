Answer questions about this git change.

## Steps

When no question follows this paste, explain this change.

1. Resolve the pinned SHAs.
   Run `git rev-parse --verify a2c67cd186d9167e547ba05e8bceb7ead092e9af` and `git rev-parse --verify 33c4b8caf704a756c235f229a1b14a0fffdfa939` in this repository.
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

base (merge-base)  a2c67cd186d9167e547ba05e8bceb7ead092e9af

head               33c4b8caf704a756c235f229a1b14a0fffdfa939

Named refs at pin: a2c67cd1 ... perf/one-iosevka-weight

Read the diff:

git diff --find-renames a2c67cd186d9167e547ba05e8bceb7ead092e9af 33c4b8caf704a756c235f229a1b14a0fffdfa939

Commits:
- 33c4b8ca perf(ui): ship one Iosevka weight and save 1 MB per export

Sources:
- commit 33c4b8ca
  https://github.com/matemolnar8/comprehende/commit/33c4b8caf704a756c235f229a1b14a0fffdfa939

The title:

Ship one Iosevka weight

The why:

Each export and the npm package carried a second Iosevka file of about 1 MB that few readers ever load.

The what (trivial):

`main.tsx` no longer imports Iosevka weight 500, so the build ships only weight 400.

## Review concerns

### 01 Drop the 500 import (`iosevka-weight`)

Removes the `@fontsource/iosevka/500.css` import. Weight 400 stays, and IBM Plex Mono keeps both of its weights.

Attention (tradeoff):
With Iosevka on, `.prose` headings, `strong`, and `th` ask for weight 600, and no Iosevka file has it. Chromium and Firefox took the 500 file before and take 400 now, so inline code there is a little lighter. In Firefox on macOS, code in headings gets no added bold and now looks regular. Decide if that is worth 1 MB per export.

[groups/iosevka-weight.md](groups/iosevka-weight.md)