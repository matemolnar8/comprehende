Answer questions about this git change.

## Steps

When no question follows this paste, explain this change.

1. Resolve the pinned SHAs.
   Run `git rev-parse --verify c3ec8612d0896862f04f0543ec82a3217a70d58b` and `git rev-parse --verify a4c415f3568b81862501cc59ddde7317c0bf1148` in this repository.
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

head               a4c415f3568b81862501cc59ddde7317c0bf1148

Named refs at pin: c3ec8612 ... HEAD

Read the diff:

git diff --find-renames c3ec8612d0896862f04f0543ec82a3217a70d58b a4c415f3568b81862501cc59ddde7317c0bf1148

Commits:
- a4c415f3 Address PR-4 review findings: drop redundant example sources, simplify GroupBrief, update schema description
- 633bb7fc feat: derive group sources from inline citations across API, pins, and UI

The title:

Derive group.sources from inline citations across remaining call sites

The what (medium):

Wires the existing `groupSourceIds` helper across the remaining raw `group.sources` readers in schema, API, and UI, removes redundant UI recomputation, and updates skill and schema guidance so inline citations attach sources automatically.

## Review concerns

### 01 Use groupSourceIds in pin routing, live payload, and UI source open (`group-source-derivation`)

Replaces raw `group.sources` lookups with `groupSourceIds(group)` in `src/schema/source.ts`, `src/api/live.ts`, and `src/ui/lib/claims.ts`, simplifies `GroupBrief.tsx` to read the derived payload directly, and adds unit tests across all group prose fields and uncited explicit ids.

[groups/group-source-derivation.md](groups/group-source-derivation.md)

### 02 Update skill, example, and schema descriptions for automatic source attachment (`skill-and-schema-wording`)

Updates `SKILL.md`, `references/example.md`, and `src/schema/review.ts` (plus regenerated `review.schema.json` and synced `.agents` copies) to state that inline citations in a group's prose attach sources automatically while `group.sources` holds only uncited ids.

[groups/skill-and-schema-wording.md](groups/skill-and-schema-wording.md)