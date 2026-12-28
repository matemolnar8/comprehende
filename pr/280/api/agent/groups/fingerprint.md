Answer questions about this review concern.

## Steps

When no question follows this paste, explain this review concern.

1. Resolve the pinned SHAs.
   Run `git rev-parse --verify 2d90517e0ff1c7c71c08c610c6c61d997102027b` and `git rev-parse --verify dc6f1aa446ac3a18cc7212302ec8b61c3e144e60` in this repository.
   Done when both objects exist.

2. Load the hunks.
   A hunk ref is a pointer into the live git diff at the pinned SHAs.
   `<path>` and `<dir>/` name every change there. `<path>@<old>+<new>` names the hunk that starts at those base and head lines.
   For each hunk ref, run `git diff --find-renames 2d90517e0ff1c7c71c08c610c6c61d997102027b dc6f1aa446ac3a18cc7212302ec8b61c3e144e60 -- <path>`. For a renamed file, pass the old path too.
   Done when every hunk ref has a matching live hunk.

3. Answer from live git.
   Read those hunks. Use the why and the what as interpretation. Live git wins when they disagree.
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

Review concern 01 of 02: Hash of the eval inputs (`fingerprint`)

The what:

`evalFingerprint` hashes every tracked file the eval depends on, with the package version and the CLI pins in `SKILL.md` removed first.

Attention (contract):
`INPUTS` decides what counts as a change. `src/ui`, `src/test`, and `*.test.ts` are out, so an edit there keeps the hash and the next push skips the suite. A new input outside the listed paths would be missed until someone adds it.

Hunk refs for this concern:
- scripts/eval/fingerprint.ts
- scripts/eval/fingerprint.test.ts