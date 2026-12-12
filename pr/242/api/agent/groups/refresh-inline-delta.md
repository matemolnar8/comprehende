Answer questions about this review concern.

## Steps

When no question follows this paste, explain this review concern.

1. Resolve the pinned SHAs.
   Run `git rev-parse --verify c3ec8612d0896862f04f0543ec82a3217a70d58b` and `git rev-parse --verify 987438a267921c5b21a58b2edb1eefc7ac6ac8e1` in this repository.
   Done when both objects exist.

2. Load the hunks.
   A hunk ref is a pointer into the live git diff at the pinned SHAs.
   For each hunk ref, run `git diff --find-renames c3ec8612d0896862f04f0543ec82a3217a70d58b 987438a267921c5b21a58b2edb1eefc7ac6ac8e1 -- <path>` and keep the hunk whose header matches the @@ range.
   Done when every hunk ref has a matching live hunk.

3. Answer from live git.
   Read those hunks. Use the why and the what as interpretation. Live git wins when they disagree.
   When you show code, quote the live git lines.
   Done when the answer quotes the live code.

## Pin

Repository: comprehende
Origin: git@github.com:matemolnar8/comprehende.git

base (merge-base)  c3ec8612d0896862f04f0543ec82a3217a70d58b

head               987438a267921c5b21a58b2edb1eefc7ac6ac8e1

Named refs at pin: c3ec8612 ... HEAD

Read the diff:

git diff --find-renames c3ec8612d0896862f04f0543ec82a3217a70d58b 987438a267921c5b21a58b2edb1eefc7ac6ac8e1

Review concern 01 of 02: Inline new and changed hunk patches in refresh output (`refresh-inline-delta`)

The why:

Every refresh previously required a separate `show` call to read even small follow-up commits.

The what:

Collects reviewable `new` and `changed` hunks (skipping lockfiles, binaries, images, and generated files), inlines `# Delta ... # End of delta` when the report plus written `review.json` fit inside `BATCH_CHARS`, and falls back to a single-quoted `read: show` command below `Groups:` when over budget.

Hunk refs for this concern:
- src/review/refresh.ts
- src/cli/commands.ts
- src/cli/args.ts
- README.md
- src/review/refresh.test.ts