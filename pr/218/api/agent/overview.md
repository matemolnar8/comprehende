Answer questions about this git change.

## Steps

When no question follows this paste, explain this change.

1. Resolve the pinned SHAs.
   Run `git rev-parse --verify 818e31a91156cc43fc01b73dd487a58c2ef4c2eb` and `git rev-parse --verify 05249f71cf8a0c18686218b05a7061dc1f2e10f5` in this repository.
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

head               05249f71cf8a0c18686218b05a7061dc1f2e10f5

Named refs at pin: origin/main ... t3/serve-survive-restarts

Read the diff:

git diff --find-renames 818e31a91156cc43fc01b73dd487a58c2ef4c2eb 05249f71cf8a0c18686218b05a7061dc1f2e10f5

Commits:
- 05249f71 Serve: read the UI from disk, fall back to the start-up copy
- 258a3699 Serve: survive rebuilds, a taken port, and a missing browser opener

Sources:
- transcript Agent reliability audit · Dec 6 Past sessions restarted serve by hand; 47 of 200 requests failed during a build
- commit Serve: survive rebuilds, a taken port, and a missing browser opener
  https://github.com/matemolnar8/comprehende/commit/258a3699
- commit Serve: read the UI from disk, fall back to the start-up copy
  https://github.com/matemolnar8/comprehende/commit/05249f71

The title:

Serve survives rebuilds, a taken port, and a missing opener

The why:

In [17+ past sessions](source:s1), agents restarted `serve` by hand after a rebuild emptied `dist/ui`, a port was taken, or `xdg-open` was missing.

The what (medium):

`serve` keeps working through `pnpm build`, a taken port, and a failing browser opener.

Things to check:
- The [first commit](source:s2) says `serve` reads `dist/ui` into memory at start; the [later commit](source:s3) overrides it, and at head `serveUi` reads each file from disk first and uses the start-up copy only for files missing on disk.

## Review concerns

### 01 UI from disk with fallback (`ui-rebuild`)

`startServer` reads `dist/ui` into a map at start, and `serveUi` serves each file from disk first, then from that map.

Attention (tradeoff):
`readUi` reads every file under `dist/ui` with `readFileSync` before the server listens, and keeps all bytes in memory for the life of the process. In exchange, a request during `pnpm build` and an old page asking for a removed hashed chunk both get a 200. The 503 "UI is missing" error now fires only when no start-up copy exists and the root is gone.

[groups/ui-rebuild.md](groups/ui-rebuild.md)

### 02 Next free port (`port`)

A shared `listen` helper tries up to `PORT_ATTEMPTS` (20) ports on `EADDRINUSE`, and the CLI prints a note when the port moved.

Attention (contract):
`startServer` and `startStaticSite` no longer reject on a taken port: `startServer({ port: 4567 })` with 4567 in use resolves on 4568. Only the CLI prints `port 4567 is in use; serving on 4568`; a script caller must read `running.port` or `running.url`. `port: 0` and errors other than `EADDRINUSE` still throw on the first try.

[groups/port.md](groups/port.md)

### 03 Opener failure message (`opener`)

`openUrl` listens for the opener's `error` and non-zero `exit` and prints `could not open a browser (<command>); open <url>` to stderr.

[groups/opener.md](groups/opener.md)