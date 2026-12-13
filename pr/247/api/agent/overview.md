Answer questions about this git change.

## Steps

When no question follows this paste, explain this change.

1. Resolve the pinned SHAs.
   Run `git rev-parse --verify b850e5a73a880d654af3fe2444a069bc0fe8525f` and `git rev-parse --verify b5480c6ba2c9722be8886fae2f86ae3c710c3d74` in this repository.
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

base (merge-base)  b850e5a73a880d654af3fe2444a069bc0fe8525f

head               b5480c6ba2c9722be8886fae2f86ae3c710c3d74

Named refs at pin: origin/main ... HEAD

Read the diff:

git diff --find-renames b850e5a73a880d654af3fe2444a069bc0fe8525f b5480c6ba2c9722be8886fae2f86ae3c710c3d74

Commits:
- b5480c6b feat(ui): add comments-only prompt toggle in comments sheet

Sources:
- pr PR #247
  https://github.com/matemolnar8/comprehende/pull/247

The title:

Comments-only prompt toggle in comments sheet

The why:

Pasting review comments into an active agent chat makes the default instructions and git pin preamble redundant noise ([PR #247](source:s1)).

The what (small):

Adds a persisted Full / Comments only toggle to the comments panel that strips instructions and the git pin from copied prompts.

## Review concerns

### 01 Comments-only prompt mode and UI toggle (`comments-only-prompt`)

The comments sheet adds a persisted Full / Comments only segmented control beside the prompt preview, backed by a mode branch in `commentsPrompt`.

[groups/comments-only-prompt.md](groups/comments-only-prompt.md)