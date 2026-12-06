Answer questions about this review concern.

## Steps

When no question follows this paste, explain this review concern.

1. Resolve the pinned SHAs.
   Run `git rev-parse --verify 1b94aabd2089dbb006b1c2e88631b77bd0a51bba` and `git rev-parse --verify 102ae6d535b0b8aaca64e24ccff2014320b20aac` in this repository.
   Done when both objects exist.

2. Load the hunks.
   A hunk ref is a pointer into the live git diff at the pinned SHAs.
   For each hunk ref, run `git diff --find-renames 1b94aabd2089dbb006b1c2e88631b77bd0a51bba 102ae6d535b0b8aaca64e24ccff2014320b20aac -- <path>` and keep the hunk whose header matches the @@ range.
   Done when every hunk ref has a matching live hunk.

3. Answer from live git.
   Read those hunks. Use the why and the what as interpretation. Live git wins when they disagree.
   When you show code, quote the live git lines.
   Done when the answer quotes the live code.

## Pin

Repository: comprehende
Origin: git@github.com:matemolnar8/comprehende.git

base (merge-base)  1b94aabd2089dbb006b1c2e88631b77bd0a51bba

head               102ae6d535b0b8aaca64e24ccff2014320b20aac

Named refs at pin: origin/main ... HEAD

Read the diff:

git diff --find-renames 1b94aabd2089dbb006b1c2e88631b77bd0a51bba 102ae6d535b0b8aaca64e24ccff2014320b20aac

Review concern 01 of 05: Deterministic fixture shapes that broke the UI (`fixture`)

Part: Browser suite

The what:

The example repo gains resized PNGs, a Markdown guide with HTML and images, a deleted file, and pinned commit dates/identity so SHAs and git blame stamps stay identical across runs and machines.

Hunk refs for this concern:
- src/git/exec.ts
- src/test/init-repo.ts
- src/test/example-repo.ts
- src/test/covering-document.ts
- scripts/build-fixture.ts
- scripts/fixture-smoke.ts
- src/review/refresh.test.ts
- CONTRIBUTING.md@58+58