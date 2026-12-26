Answer questions about this review concern.

## Steps

When no question follows this paste, explain this review concern.

1. Resolve the pinned SHAs.
   Run `git rev-parse --verify a9fe0b7d738b104942bf321b95cdafd48205851f` and `git rev-parse --verify 7d360019b9496de665a81269422bb4386dd5b49d` in this repository.
   Done when both objects exist.

2. Load the hunks.
   A hunk ref is a pointer into the live git diff at the pinned SHAs.
   For each hunk ref, run `git diff --find-renames a9fe0b7d738b104942bf321b95cdafd48205851f 7d360019b9496de665a81269422bb4386dd5b49d -- <path>` and keep the hunk whose header matches the @@ range.
   Done when every hunk ref has a matching live hunk.

3. Answer from live git.
   Read those hunks. Use the why and the what as interpretation. Live git wins when they disagree.
   When you show code, quote the live git lines.
   Done when the answer quotes the live code.

## Pin

Repository: comprehende
Origin: git@github.com:matemolnar8/comprehende.git

base (merge-base)  a9fe0b7d738b104942bf321b95cdafd48205851f

head               7d360019b9496de665a81269422bb4386dd5b49d

Named refs at pin: a9fe0b7d738b104942bf321b95cdafd48205851f ... 7d360019b9496de665a81269422bb4386dd5b49d

Read the diff:

git diff --find-renames a9fe0b7d738b104942bf321b95cdafd48205851f 7d360019b9496de665a81269422bb4386dd5b49d

Review concern 01 of 03: Compute exact universal Git facts (`git-facts`)

The what:

Adds `readFacts` and `formatFacts` to compute bounded, universal Git verification facts in one batched blob read and one repo-wide `git grep`.

Attention (contract):
`readFacts` caps export grep targets at 24 symbols (`MAX_GREP_SYMBOLS`) and total output at 4,000 characters (`MAX_FACTS_CHARS`), placing `unchecked exports` and `checked exports with no outside callers` first so the agent knows which symbols still need manual `git grep`. Confirm whether the 24-symbol and 4,000-character caps fit typical large diffs.

Hunk refs for this concern:
- src/review/facts.ts
- src/review/facts.test.ts