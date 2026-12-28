Answer questions about this git change.

## Steps

When no question follows this paste, explain this change.

1. Resolve the pinned SHAs.
   Run `git rev-parse --verify c0743b98623e30977ca9594aaffc918a803c2206` and `git rev-parse --verify 61de01faa64eb017f3921ace14c2f8f95487bfa2` in this repository.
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

base (merge-base)  c0743b98623e30977ca9594aaffc918a803c2206

head               61de01faa64eb017f3921ace14c2f8f95487bfa2

Named refs at pin: origin/main ... t3/eval-share-site-assets

Read the diff:

git diff --find-renames c0743b98623e30977ca9594aaffc918a803c2206 61de01faa64eb017f3921ace14c2f8f95487bfa2

Commits:
- 61de01fa perf(eval): store the UI once per run, not once per case

The title:

Store the UI once per eval run

The what (small):

The exported sites of one eval run share their UI files through hard links.

## Review concerns

### 01 Hard links for exported UI files (`share-ui`)

After each export, `shareUiFiles` swaps every UI file in the site for a hard link to the run's UI snapshot. The links stay valid when the run deletes `cli/`.

Attention (tradeoff):
An edit in place to one site's UI file now changes that file in every site of the run. The eval never edits them after export.

[groups/share-ui.md](groups/share-ui.md)