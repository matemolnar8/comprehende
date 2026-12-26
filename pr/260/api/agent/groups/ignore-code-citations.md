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

Review concern 03 of 03: Ignore code spans in citation extraction (`ignore-code-citations`)

Part: citation-fix

The what:

Strips CommonMark fenced code blocks and inline code spans in src/schema/source.ts before scanning for source: links, so examples like `[text](source:id)` do not fail validate.

Attention (contract):
Replaced inline code spans emit a single space rather than an empty string: `[text]` + `` `mid` `` + `(source:id)` stays non-matching while `[`code`](source:s1)` still matches and extracts s1.

Hunk refs for this concern:
- src/schema/source.ts
- src/schema/source.test.ts