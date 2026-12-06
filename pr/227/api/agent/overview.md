Answer questions about this git change.

## Steps

When no question follows this paste, explain this change.

1. Resolve the pinned SHAs.
   Run `git rev-parse --verify 83108ffba0a5de51932e747fd42ce701235a5393` and `git rev-parse --verify 11ad320553faf05775a8c3ef2c6e5df88e91c717` in this repository.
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

base (merge-base)  83108ffba0a5de51932e747fd42ce701235a5393

head               11ad320553faf05775a8c3ef2c6e5df88e91c717

Named refs at pin: origin/main ... HEAD

Read the diff:

git diff --find-renames 83108ffba0a5de51932e747fd42ce701235a5393 11ad320553faf05775a8c3ef2c6e5df88e91c717

Commits:
- 11ad3205 Schema: use 'for example' in group id error message
- 7b80bf62 Schema: require lowercase kebab-case slugs for group ids

The title:

Restrict group ids to lowercase kebab-case slugs

The why:

PR #221 decoded group ids on disk to fix static-host 404s, but non-slug ids still risked case/Unicode collisions and Windows-reserved filename errors; restricting `group.id` in the schema removes that class of error.

The what (small):

Enforces lowercase kebab-case slugs (excluding Windows reserved device names) on `group.id` in the schema and replaces static-export percent-escaping in `apiFsRel` with direct safety guards.

## Review concerns

### 01 Enforce lowercase slug group ids in schema (`schema-slug-contract`)

Adds `GROUP_ID_PATTERN`, `WINDOWS_RESERVED_GROUP_ID_PATTERN`, and `isSafeGroupId` in `types.ts`, validates `group.id` in `review.ts`, and adds behavioral tests for valid slugs, bad formats, and Windows reserved names.

Attention (contract):
Enforcing the slug pattern in `groupSchema` is a breaking change for any older `review.json` with uppercase, spaced, or punctuated group ids: `validate`, `serve`, `refresh`, and `export` now reject them until renamed. Keeping the Windows reserved-name check in Zod `.refine` (not in the JSON Schema `pattern`) keeps the emitted regex lookahead-free and preserves a distinct error message.

[groups/schema-slug-contract.md](groups/schema-slug-contract.md)

### 02 Replace export group-id escaping with safety guards (`export-path-guards`)

Removes percent-escaping from `apiFsRel` now that valid group ids are URL- and OS-safe slugs, and guards direct `apiFsRel` callers with `safeGroupFileName` and `safeFilePath`.

Depends on:
- 01 Enforce lowercase slug group ids in schema (`schema-slug-contract`)

[groups/export-path-guards.md](groups/export-path-guards.md)

### 03 Regenerated schema and skill guidance (`schema-and-skill-sync`)

Documents lowercase slug group ids in `SKILL.md` and syncs the regenerated `review.schema.json` across `src/schema/`, `skills-next/`, and `.agents/`.

Depends on:
- 01 Enforce lowercase slug group ids in schema (`schema-slug-contract`)

[groups/schema-and-skill-sync.md](groups/schema-and-skill-sync.md)