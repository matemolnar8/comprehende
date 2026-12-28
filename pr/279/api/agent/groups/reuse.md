Answer questions about this review concern.

## Steps

When no question follows this paste, explain this review concern.

1. Resolve the pinned SHAs.
   Run `git rev-parse --verify 2d90517e0ff1c7c71c08c610c6c61d997102027b` and `git rev-parse --verify 9498a9aec94ec18a3736ad64f80978e2dc545d1f` in this repository.
   Done when both objects exist.

2. Load the hunks.
   A hunk ref is a pointer into the live git diff at the pinned SHAs.
   `<path>` and `<dir>/` name every change there. `<path>@<old>+<new>` names the hunk that starts at those base and head lines.
   For each hunk ref, run `git diff --find-renames 2d90517e0ff1c7c71c08c610c6c61d997102027b 9498a9aec94ec18a3736ad64f80978e2dc545d1f -- <path>`. For a renamed file, pass the old path too.
   Done when every hunk ref has a matching live hunk.

3. Answer from live git.
   Read those hunks. Use the why and the what as interpretation. Live git wins when they disagree.
   When you show code, quote the live git lines.
   Done when the answer quotes the live code.

## Pin

Repository: comprehende
Origin: git@github.com:matemolnar8/comprehende.git

base (merge-base)  2d90517e0ff1c7c71c08c610c6c61d997102027b

head               9498a9aec94ec18a3736ad64f80978e2dc545d1f

Named refs at pin: origin/main ... t3/tests-reuse-workers

Read the diff:

git diff --find-renames 2d90517e0ff1c7c71c08c610c6c61d997102027b 9498a9aec94ec18a3736ad64f80978e2dc545d1f

Review concern 01 of 01: Shared workers, and tests that clean up (`reuse`)

The what:

`isolate: false` turns on worker reuse. The two tests that relied on a fresh process now restore or avoid shared state.

Attention (tradeoff):
Test files in one worker now share globals, `process.env`, and loaded modules. Vitest undoes `vi` stubs and spies before each test, but a test that changes anything else and does not put it back can fail another file, and only for some file orders.

Hunk refs for this concern:
- scripts/eval/graders.test.ts
- scripts/eval/graders.ts
- scripts/eval/run.ts
- src/ui/lib/copy-text.test.ts
- vite.config.ts