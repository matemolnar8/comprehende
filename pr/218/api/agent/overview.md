Answer questions about this git change.

## Steps

When no question follows this paste, explain this change.

1. Resolve the pinned SHAs.
   Run `git rev-parse --verify 818e31a91156cc43fc01b73dd487a58c2ef4c2eb` and `git rev-parse --verify 8e3865c030bed9d378b66c0892313a33d996c302` in this repository.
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

base (merge-base)  818e31a91156cc43fc01b73dd487a58c2ef4c2eb

head               8e3865c030bed9d378b66c0892313a33d996c302

Named refs at pin: origin/main ... origin/t3/serve-survive-restarts

Read the diff:

git diff --find-renames 818e31a91156cc43fc01b73dd487a58c2ef4c2eb 8e3865c030bed9d378b66c0892313a33d996c302

Commits:
- 8e3865c0 Serve: skip UI files a build has truncated, drop stale listen listeners
- e79c7714 Serve: cache only start-up copies of hashed assets forever
- 998a5a87 Serve: serve hashed assets from the start-up copy first, start mid-build
- 05249f71 Serve: read the UI from disk, fall back to the start-up copy
- 258a3699 Serve: survive rebuilds, a taken port, and a missing browser opener

Sources:
- transcript Agent reliability audit · Dec 6 Past sessions restarted serve by hand; 47 of 200 requests failed during a build
- commit Serve: survive rebuilds, a taken port, and a missing browser opener
  https://github.com/matemolnar8/comprehende/commit/258a3699
- commit Serve: read the UI from disk, fall back to the start-up copy
  https://github.com/matemolnar8/comprehende/commit/05249f71
- commit Serve: serve hashed assets from the start-up copy first, start mid-build
  https://github.com/matemolnar8/comprehende/commit/998a5a87
- commit Serve: cache only start-up copies of hashed assets forever
  https://github.com/matemolnar8/comprehende/commit/e79c7714
- pr-comment Cursor Bugbot on PR #218
  https://github.com/matemolnar8/comprehende/pull/218#discussion_r4815579991
- pr-comment Cursor Bugbot on PR #218
  https://github.com/matemolnar8/comprehende/pull/218#discussion_r4815579997
- commit Serve: skip UI files a build has truncated, drop stale listen listeners
  https://github.com/matemolnar8/comprehende/commit/8e3865c0

The title:

Serve survives rebuilds, a taken port, and a missing opener

The why:

In [17+ past sessions](source:s1), agents restarted `serve` by hand after a rebuild emptied `dist/ui`, a port was taken, or `xdg-open` was missing.

The what (medium):

`serve` keeps working through `pnpm build`, a taken port, and a failing browser opener.

Things to check:
- The [first commit](source:s2) says `serve` reads `dist/ui` into memory at start; the [later commit](source:s3) overrides it. At head, `serveUi` reads from disk first, except an `/assets/` name the start-up copy holds, which [comes from memory](source:s4).

## Review concerns

### 01 UI from disk with fallback (`ui-rebuild`)

`startServer` reads `dist/ui` into a map at start. `serveUi` serves an `/assets/` name from that map first, and every other file from disk first, with the map as fallback.

Attention (tradeoff):
`readUi` reads every file under `dist/ui` (about 20 MB here) into memory before the server listens, and keeps it for the life of the process. In exchange, a request during `pnpm build`, a chunk the build is still writing, and an old page asking for a removed chunk all get the start-up bytes. `readWhole` treats an empty file, or one that grew during the read, as not there; a write that pauses after that check can still slip through. A page opened on a later build can still miss a lazy chunk after the next build, until a reload.

[groups/ui-rebuild.md](groups/ui-rebuild.md)

### 02 Next free port (`port`)

A shared `listen` helper tries up to `PORT_ATTEMPTS` (20) ports on `EADDRINUSE`, and the CLI prints a note when the port moved.

Attention (contract):
`startServer` and `startStaticSite` no longer reject on a taken port: `startServer({ port: 4567 })` with 4567 in use resolves on 4568. Only the CLI prints `port 4567 is in use; serving on 4568`; a script caller must read `running.port` or `running.url`. `port: 0` and errors other than `EADDRINUSE` still throw on the first try.

[groups/port.md](groups/port.md)

### 03 Opener failure message (`opener`)

`openUrl` listens for the opener's `error` and non-zero `exit` and prints `could not open a browser (<command>); open <url>` to stderr.

[groups/opener.md](groups/opener.md)