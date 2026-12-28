Answer questions about this review concern.

## Steps

When no question follows this paste, explain this review concern.

1. Resolve the pinned SHAs.
   Run `git rev-parse --verify c0743b98623e30977ca9594aaffc918a803c2206` and `git rev-parse --verify 61de01faa64eb017f3921ace14c2f8f95487bfa2` in this repository.
   Done when both objects exist.

2. Load the hunks.
   A hunk ref is a pointer into the live git diff at the pinned SHAs.
   `<path>` and `<dir>/` name every change there. `<path>@<old>+<new>` names the hunk that starts at those base and head lines.
   For each hunk ref, run `git diff --find-renames c0743b98623e30977ca9594aaffc918a803c2206 61de01faa64eb017f3921ace14c2f8f95487bfa2 -- <path>`. For a renamed file, pass the old path too.
   Done when every hunk ref has a matching live hunk.

3. Answer from live git.
   Read those hunks. Use the why and the what as interpretation. Live git wins when they disagree.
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

Review concern 01 of 01: Hard links for exported UI files (`share-ui`)

The what:

After each export, `shareUiFiles` swaps every UI file in the site for a hard link to the run's UI snapshot. The links stay valid when the run deletes `cli/`.

Attention (tradeoff):
An edit in place to one site's UI file now changes that file in every site of the run. The eval never edits them after export.

Hunk refs for this concern:
- scripts/eval/run.ts
- scripts/eval/skill.test.ts
- scripts/eval/skill.ts