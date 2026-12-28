Answer questions about this git change.

## Steps

When no question follows this paste, explain this change.

1. Resolve the pinned SHAs.
   Run `git rev-parse --verify 2d90517e0ff1c7c71c08c610c6c61d997102027b` and `git rev-parse --verify dc6f1aa446ac3a18cc7212302ec8b61c3e144e60` in this repository.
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

base (merge-base)  2d90517e0ff1c7c71c08c610c6c61d997102027b

head               dc6f1aa446ac3a18cc7212302ec8b61c3e144e60

Named refs at pin: origin/main ... t3/eval-skip-proven-inputs

Read the diff:

git diff --find-renames 2d90517e0ff1c7c71c08c610c6c61d997102027b dc6f1aa446ac3a18cc7212302ec8b61c3e144e60

Commits:
- dc6f1aa4 fix(ci): leave only the SKILL.md pins out of the eval hash
- f6140c41 fix(ci): keep a running eval when a later push skips the suite
- 3cb2ed5a Merge remote-tracking branch 'origin/main' into t3/eval-skip-proven-inputs
- 8b3aacad ci(eval): skip the paid suite when its inputs already have a green run

Sources:
- pr PR #280
  https://github.com/matemolnar8/comprehende/pull/280

The title:

Skip the paid eval when its inputs already passed

The what (small):

A push to `main` skips the graded eval when a hash of its inputs already has a green run.

## Review concerns

### 01 Hash of the eval inputs (`fingerprint`)

`evalFingerprint` hashes every tracked file the eval depends on, with the package version and the CLI pins in `SKILL.md` removed first.

Attention (contract):
`INPUTS` decides what counts as a change. `src/ui`, `src/test`, and `*.test.ts` are out, so an edit there keeps the hash and the next push skips the suite. A new input outside the listed paths would be missed until someone adds it.

[groups/fingerprint.md](groups/fingerprint.md)

### 02 Skip job in the eval workflow (`skip-job`)

A new `inputs` job looks up the hash in the Actions cache, and `eval` runs only on a miss or a manual start. A passed eval saves the hash. The concurrency group moves to the `eval` job, so a push that skips cancels nothing.

Attention (tradeoff):
A green run now proves its inputs until the cache entry goes, so a later push no longer gives a second sample of a flaky case. A failed or cancelled run saves nothing, and so does a run with no Muse credential.

Depends on:
- 01 Hash of the eval inputs (`fingerprint`)

[groups/skip-job.md](groups/skip-job.md)