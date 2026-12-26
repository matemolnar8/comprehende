Answer questions about this git change.

## Steps

When no question follows this paste, explain this change.

1. Resolve the pinned SHAs.
   Run `git rev-parse --verify 561e9174d277620878f834746e544acd575a0db5` and `git rev-parse --verify 344123f1a905ae52b6528ae492ec7fdbc4a67bb0` in this repository.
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

base (merge-base)  561e9174d277620878f834746e544acd575a0db5

head               344123f1a905ae52b6528ae492ec7fdbc4a67bb0

Named refs at pin: origin/main ... HEAD

Read the diff:

git diff --find-renames 561e9174d277620878f834746e544acd575a0db5 344123f1a905ae52b6528ae492ec7fdbc4a67bb0

Commits:
- 344123f1 perf(export): trim UI fonts, duplicate wasm, unused Shiki themes, and mechanical blame
- e3ac9abf fix(schema): ignore inline code and fenced blocks in citation extraction

Sources:
- pr PR #260
  https://github.com/matemolnar8/comprehende/pull/260

The title:

Shrink static exports and ignore inline-code citations

The why:

Static exports wrote 11–38 MB across hundreds of files for unused fonts, duplicate WASM, unused syntax themes, and mechanical blame; literal citation examples in code spans also failed validate ([PR #260](source:s1)).

The what (medium):

Cuts static export size by 40–53% across UI assets and mechanical blame, and stops citation extraction from matching links inside Markdown code spans or fenced blocks.

## Review concerns

### 01 UI build diet and theme pruning (`ui-assets-and-themes`)

Drops legacy .woff fonts and the duplicate worker Oniguruma WASM chunk during the Vite build, emits a shiki-themes.json manifest, and prunes unused syntax theme chunks during exportStaticSite.

Attention (tradeoff):
dedupeOnigurumaWasm rewrites worker references to the main wasm-*.js chunk after hashing without re-hashing worker-*.js; it checks exact body equality past the leading var/let/const keyword and leaves both files untouched if upstream output diverges.

[groups/ui-assets-and-themes.md](groups/ui-assets-and-themes.md)

### 02 Skip mechanical blame and handle 404s (`skip-mechanical-blame`)

Omits api/blame snapshots from listResources for lockfiles, binary, generated, and mechanical files, and turns unstructured or static-server 404 responses into clear Inspector notices.

Attention (contract):
ApiReview stays identical between live serve and static export; Inspector distinguishes missing export blame via HTTP 404 responses (unstructured HTML 404 or JSON { error: "not found" }) rather than adding an export-only field.

[groups/skip-mechanical-blame.md](groups/skip-mechanical-blame.md)

### 03 Ignore code spans in citation extraction (`ignore-code-citations`)

Strips CommonMark fenced code blocks and inline code spans in src/schema/source.ts before scanning for source: links, so examples like `[text](source:id)` do not fail validate.

Attention (contract):
Replaced inline code spans emit a single space rather than an empty string: `[text]` + `` `mid` `` + `(source:id)` stays non-matching while `[`code`](source:s1)` still matches and extracts s1.

[groups/ignore-code-citations.md](groups/ignore-code-citations.md)