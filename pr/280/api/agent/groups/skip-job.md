Answer questions about this review concern.

## Steps

When no question follows this paste, explain this review concern.

1. Resolve the pinned SHAs.
   Run `git rev-parse --verify c0743b98623e30977ca9594aaffc918a803c2206` and `git rev-parse --verify 8b3aacad25052899ef8afc3eee6657a70693de65` in this repository.
   Done when both objects exist.

2. Load the hunks.
   A hunk ref is a pointer into the live git diff at the pinned SHAs.
   `<path>` and `<dir>/` name every change there. `<path>@<old>+<new>` names the hunk that starts at those base and head lines.
   For each hunk ref, run `git diff --find-renames c0743b98623e30977ca9594aaffc918a803c2206 8b3aacad25052899ef8afc3eee6657a70693de65 -- <path>`. For a renamed file, pass the old path too.
   Done when every hunk ref has a matching live hunk.

3. Answer from live git.
   Read those hunks. Use the why and the what as interpretation. Live git wins when they disagree.
   When you show code, quote the live git lines.
   Done when the answer quotes the live code.

## Pin

Repository: comprehende
Origin: git@github.com:matemolnar8/comprehende.git

base (merge-base)  c0743b98623e30977ca9594aaffc918a803c2206

head               8b3aacad25052899ef8afc3eee6657a70693de65

Named refs at pin: origin/main ... t3/eval-skip-proven-inputs

Read the diff:

git diff --find-renames c0743b98623e30977ca9594aaffc918a803c2206 8b3aacad25052899ef8afc3eee6657a70693de65

Review concern 02 of 02: Skip job in the eval workflow (`skip-job`)

The what:

A new `inputs` job looks up the hash in the Actions cache, and `eval` runs only on a miss or a manual start. A passed eval saves the hash.

Attention (tradeoff):
A green run now proves its inputs until the cache entry goes, so a later push no longer gives a second sample of a flaky case. A failed or cancelled run saves nothing, and so does a run with no Muse credential.

Depends on:
- 01 Hash of the eval inputs (`fingerprint`)

Hunk refs for this concern:
- .github/workflows/eval.yml
- docs/eval.md