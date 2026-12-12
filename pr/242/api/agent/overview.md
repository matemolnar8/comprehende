Answer questions about this git change.

## Steps

When no question follows this paste, explain this change.

1. Resolve the pinned SHAs.
   Run `git rev-parse --verify c3ec8612d0896862f04f0543ec82a3217a70d58b` and `git rev-parse --verify 987438a267921c5b21a58b2edb1eefc7ac6ac8e1` in this repository.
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

base (merge-base)  c3ec8612d0896862f04f0543ec82a3217a70d58b

head               987438a267921c5b21a58b2edb1eefc7ac6ac8e1

Named refs at pin: c3ec8612 ... HEAD

Read the diff:

git diff --find-renames c3ec8612d0896862f04f0543ec82a3217a70d58b 987438a267921c5b21a58b2edb1eefc7ac6ac8e1

Commits:
- 987438a2 Address PR-5 review findings: document-aware refresh budget, PowerShell $? gate, single-quoted read: show
- 53e301e9 feat(refresh): inline budgeted delta patches and fix pin schema rule

The title:

Inline delta patches in refresh and chain hosted-export step 1

The what (large):

Inlines budget-checked numbered patches for `new` and `changed` hunks in `comprehende refresh`, chains hosted-export fetching into Refresh Step 1, and fixes PowerShell and `pr-comment` pin instructions.

## Review concerns

### 01 Inline new and changed hunk patches in refresh output (`refresh-inline-delta`)

Collects reviewable `new` and `changed` hunks (skipping lockfiles, binaries, images, and generated files), inlines `# Delta ... # End of delta` when the report plus written `review.json` fit inside `BATCH_CHARS`, and falls back to a single-quoted `read: show` command below `Groups:` when over budget.

[groups/refresh-inline-delta.md](groups/refresh-inline-delta.md)

### 02 Chain hosted-export fetch and fix PowerShell and pin guidance (`refresh-skill-docs`)

Updates `refresh.md` and `powershell.md` (and their synced `.agents` copies) to chain hosted-export fetch into step 1, gate PowerShell fetch+refresh on `$?`, point `pr-comment` pin updates at SKILL.md, and document inline delta and cut-output handling, with structural checks in `skill.test.ts`.

[groups/refresh-skill-docs.md](groups/refresh-skill-docs.md)