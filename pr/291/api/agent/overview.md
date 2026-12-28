Answer questions about this git change.

## Steps

When no question follows this paste, explain this change.

1. Resolve the pinned SHAs.
   Run `git rev-parse --verify ad4082260b4943f7c725ad6b730951caff7ba9e2` and `git rev-parse --verify f32c16e96d27feee96e43bd7fc95d4263cc8efc5` in this repository.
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

base (merge-base)  ad4082260b4943f7c725ad6b730951caff7ba9e2

head               f32c16e96d27feee96e43bd7fc95d4263cc8efc5

Named refs at pin: origin/main ... perf/skip-previous-scans

Read the diff:

git diff --find-renames ad4082260b4943f7c725ad6b730951caff7ba9e2 f32c16e96d27feee96e43bd7fc95d4263cc8efc5

Commits:
- f32c16e9 perf(review): skip two scans of the previous diff that nothing reads

Sources:
- pr PR #291
  https://github.com/matemolnar8/comprehende/pull/291

The title:

Skip two unused scans of the previous diff

The why:

[PR #291](source:s1) says `refresh` and the Changes view scanned the previous range for moved lines and generated files, and nothing read the results.

The what (trivial):

`refresh` and the Changes view read the previous range without the moved-line and generated-file scans.

## Review concerns

### 01 Read of the previous range (`previous-read`)

Both callers of `readDiff` for the previous range pass `{ moved: false, generated: false }`. The read of the current range in `cmdRefresh` keeps the defaults, which run both scans.

Attention (tradeoff):
On the previous diff, `moved` and `generated` are now always unset, and the `DiffFile` type does not say so. Code that later reads them there gets no error and sees no moved or generated lines. [PR #291](source:s1) accepts this and asks a later feature to turn the scans back on.

[groups/previous-read.md](groups/previous-read.md)