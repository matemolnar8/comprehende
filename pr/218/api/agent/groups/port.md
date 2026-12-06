Answer questions about this review concern.

## Steps

When no question follows this paste, explain this review concern.

1. Resolve the pinned SHAs.
   Run `git rev-parse --verify 818e31a91156cc43fc01b73dd487a58c2ef4c2eb` and `git rev-parse --verify e79c7714789bc9797ba3d9bd9cd09e168803dd3b` in this repository.
   Done when both objects exist.

2. Load the hunks.
   A hunk ref is a pointer into the live git diff at the pinned SHAs.
   For each hunk ref, run `git diff --find-renames 818e31a91156cc43fc01b73dd487a58c2ef4c2eb e79c7714789bc9797ba3d9bd9cd09e168803dd3b -- <path>` and keep the hunk whose header matches the @@ range.
   Done when every hunk ref has a matching live hunk.

3. Answer from live git.
   Read those hunks. Use the why and the what as interpretation. Live git wins when they disagree.
   When you show code, quote the live git lines.
   Done when the answer quotes the live code.

## Pin

Repository: comprehende
Origin: git@github.com:matemolnar8/comprehende.git

base (merge-base)  818e31a91156cc43fc01b73dd487a58c2ef4c2eb

head               e79c7714789bc9797ba3d9bd9cd09e168803dd3b

Named refs at pin: origin/main ... origin/t3/serve-survive-restarts

Read the diff:

git diff --find-renames 818e31a91156cc43fc01b73dd487a58c2ef4c2eb e79c7714789bc9797ba3d9bd9cd09e168803dd3b

Review concern 02 of 03: Next free port (`port`)

Part: Port fallback

The what:

A shared `listen` helper tries up to `PORT_ATTEMPTS` (20) ports on `EADDRINUSE`, and the CLI prints a note when the port moved.

Attention (contract):
`startServer` and `startStaticSite` no longer reject on a taken port: `startServer({ port: 4567 })` with 4567 in use resolves on 4568. Only the CLI prints `port 4567 is in use; serving on 4568`; a script caller must read `running.port` or `running.url`. `port: 0` and errors other than `EADDRINUSE` still throw on the first try.

Hunk refs for this concern:
- src/server/http.ts@23+24
- src/server/http.ts@49+53
- src/server/http.ts@175+241
- src/server/http.ts@190+255
- src/cli/main.ts@71+71
- src/server/http.test.ts@242+242
- README.md