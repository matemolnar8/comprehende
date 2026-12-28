Answer questions about this review concern.

## Steps

When no question follows this paste, explain this review concern.

1. Resolve the pinned SHAs.
   Run `git rev-parse --verify 2d90517e0ff1c7c71c08c610c6c61d997102027b` and `git rev-parse --verify 3f6e20a415dfec6012e202f3023536854ca32460` in this repository.
   Done when both objects exist.

2. Load the hunks.
   A hunk ref is a pointer into the live git diff at the pinned SHAs.
   `<path>` and `<dir>/` name every change there. `<path>@<old>+<new>` names the hunk that starts at those base and head lines.
   For each hunk ref, run `git diff --find-renames 2d90517e0ff1c7c71c08c610c6c61d997102027b 3f6e20a415dfec6012e202f3023536854ca32460 -- <path>`. For a renamed file, pass the old path too.
   Done when every hunk ref has a matching live hunk.

3. Answer from live git.
   Read those hunks. Use the why and the what as interpretation. Live git wins when they disagree.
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

Review concern 01 of 01: Drop the 500 import (`iosevka-weight`)

The what:

Removes the `@fontsource/iosevka/500.css` import. Weight 400 stays, and IBM Plex Mono keeps both of its weights.

Attention (tradeoff):
With "Iosevka for code" on, `.prose` headings, `strong`, `th`, and `summary` ask for weight 600, and no Iosevka file has it. Chromium and Firefox took the 500 file before and take 400 now. [PR #289](source:s1) says code in H1 and H2 looks regular in Firefox. Decide if that is worth 1 MB per export.

Hunk refs for this concern:
- src/ui/main.tsx