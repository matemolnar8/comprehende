Answer questions about this review concern.

## Steps

When no question follows this paste, explain this review concern.

1. Resolve the pinned SHAs.
   Run `git rev-parse --verify 561e9174d277620878f834746e544acd575a0db5` and `git rev-parse --verify 344123f1a905ae52b6528ae492ec7fdbc4a67bb0` in this repository.
   Done when both objects exist.

2. Load the hunks.
   A hunk ref is a pointer into the live git diff at the pinned SHAs.
   For each hunk ref, run `git diff --find-renames 561e9174d277620878f834746e544acd575a0db5 344123f1a905ae52b6528ae492ec7fdbc4a67bb0 -- <path>` and keep the hunk whose header matches the @@ range.
   Done when every hunk ref has a matching live hunk.

3. Answer from live git.
   Read those hunks. Use the why and the what as interpretation. Live git wins when they disagree.
   When you show code, quote the live git lines.
   Done when the answer quotes the live code.

## Pin

Repository: comprehende
Origin: git@github.com:matemolnar8/comprehende.git

base (merge-base)  561e9174d277620878f834746e544acd575a0db5

head               344123f1a905ae52b6528ae492ec7fdbc4a67bb0

Named refs at pin: origin/main ... HEAD

Read the diff:

git diff --find-renames 561e9174d277620878f834746e544acd575a0db5 344123f1a905ae52b6528ae492ec7fdbc4a67bb0

Review concern 02 of 03: Skip mechanical blame and handle 404s (`skip-mechanical-blame`)

Part: export-diet

The what:

Omits api/blame snapshots from listResources for lockfiles, binary, generated, and mechanical files, and turns unstructured or static-server 404 responses into clear Inspector notices.

Attention (contract):
ApiReview stays identical between live serve and static export; Inspector distinguishes missing export blame via HTTP 404 responses (unstructured HTML 404 or JSON { error: "not found" }) rather than adding an export-only field.

Hunk refs for this concern:
- src/api/live.ts
- src/api/live.test.ts
- src/api/export.test.ts@124+124
- src/ui/api.ts
- src/ui/components/Inspector.tsx
- e2e/ui.spec.ts