Answer questions about this review concern.

## Steps

When no question follows this paste, explain this review concern.

1. Resolve the pinned SHAs.
   Run `git rev-parse --verify a2c67cd186d9167e547ba05e8bceb7ead092e9af` and `git rev-parse --verify 33c4b8caf704a756c235f229a1b14a0fffdfa939` in this repository.
   Done when both objects exist.

2. Load the hunks.
   A hunk ref is a pointer into the live git diff at the pinned SHAs.
   `<path>` and `<dir>/` name every change there. `<path>@<old>+<new>` names the hunk that starts at those base and head lines.
   For each hunk ref, run `git diff --find-renames a2c67cd186d9167e547ba05e8bceb7ead092e9af 33c4b8caf704a756c235f229a1b14a0fffdfa939 -- <path>`. For a renamed file, pass the old path too.
   Done when every hunk ref has a matching live hunk.

3. Answer from live git.
   Read those hunks. Use the why and the what as interpretation. Live git wins when they disagree.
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

Review concern 01 of 01: Drop the 500 import (`iosevka-weight`)

The why:

The [commit](source:s1) says only inline code in headings, bold text, and table headers of rendered Markdown used the file, with Iosevka on.

The what:

Removes the `@fontsource/iosevka/500.css` import. Weight 400 stays, and IBM Plex Mono keeps both of its weights.

Attention (tradeoff):
With Iosevka on, `.prose` headings, `strong`, and `th` ask for weight 600, and no Iosevka file has it. Chromium and Firefox took the 500 file before and take 400 now, so inline code there is a little lighter. In Firefox on macOS, code in headings gets no added bold and now looks regular. Decide if that is worth 1 MB per export.

Hunk refs for this concern:
- src/ui/main.tsx