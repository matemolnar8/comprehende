import { createServer, type IncomingMessage, type Server, type ServerResponse } from "node:http";
import { createReadStream, existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { readFile } from "node:fs/promises";
import { extname, join, relative, sep } from "node:path";
import { ApiError } from "../api/error.ts";
import {
  openReview,
  pinReviewSource,
  renderResource,
  snapshotJson,
  type Snapshot,
} from "../api/live.ts";
import { isSafePath, parseApiPath } from "../api/paths.ts";
import { GitError } from "../git/exec.ts";
import { resolveInsideRoot, type PinnedRange } from "../git/repo.ts";
import { findPackageRoot } from "../package-root.ts";

export type ServeOptions = {
  cwd: string;
  dataPath: string;
  port: number;
  uiRoot?: string;
  pin?: PinnedRange;
};

const LOOPBACK_HOST = "127.0.0.1";
const LOOPBACK_ORIGIN = `http://${LOOPBACK_HOST}`;
/** How many ports from the requested one serve tries before it gives up. */
const PORT_ATTEMPTS = 20;

const MIME: Record<string, string> = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".md": "text/markdown; charset=utf-8",
  ".svg": "image/svg+xml",
  ".map": "application/json; charset=utf-8",
  ".woff2": "font/woff2",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".gif": "image/gif",
  ".webp": "image/webp",
  ".bmp": "image/bmp",
  ".avif": "image/avif",
  ".ico": "image/x-icon",
};

export type RunningServer = {
  server: Server;
  port: number;
  url: string;
};

/** Starts on `opts.port`, or on the next free port when it is taken. `port: 0` picks any free port. */
export async function startServer(opts: ServeOptions): Promise<RunningServer> {
  const uiRoot = opts.uiRoot ?? join(findPackageRoot(), "dist/ui");
  const ui = { root: uiRoot, startup: readUi(uiRoot) };
  const pin = opts.pin ?? (await pinReviewSource(opts.cwd, opts.dataPath));
  const bound: ServeOptions = { ...opts, pin };
  const server = createServer((req, res) => {
    void handle(req, res, bound, ui);
  });
  return listen(server, opts.port);
}

/**
 * Serve reads the UI from disk, so a rebuild shows on reload. `pnpm build`
 * empties `dist/ui` and writes every file again, so a file missing on disk,
 * and every `/assets/` name, comes from the copy read at start when it has
 * one: the build window and a page that still asks for old chunks both keep
 * working.
 */
type Ui = { root: string; startup: ReadonlyMap<string, Buffer> };

/** Skips what a running build removes while we read, so `serve` can start mid-build. */
function readUi(root: string): Map<string, Buffer> {
  const files = new Map<string, Buffer>();
  let entries;
  try {
    entries = readdirSync(root, { recursive: true, withFileTypes: true });
  } catch {
    return files;
  }
  for (const entry of entries) {
    if (entry.isFile()) {
      const abs = join(entry.parentPath, entry.name);
      try {
        files.set(relative(root, abs).split(sep).join("/"), readFileSync(abs));
      } catch {
        // Removed by a build since the listing.
      }
    }
  }
  return files;
}

async function listen(server: Server, port: number): Promise<RunningServer> {
  for (let attempt = 0; ; attempt++) {
    try {
      await new Promise<void>((resolveListen, reject) => {
        server.once("error", reject);
        server.listen(port + attempt, LOOPBACK_HOST, () => {
          server.off("error", reject);
          resolveListen();
        });
      });
      break;
    } catch (error) {
      if (port === 0 || attempt + 1 >= PORT_ATTEMPTS || !isAddressInUse(error)) {
        throw error;
      }
    }
  }
  const address = server.address();
  if (address === null || typeof address === "string") {
    throw new Error(`server failed to bind ${LOOPBACK_HOST}`);
  }
  return { server, port: address.port, url: `${LOOPBACK_ORIGIN}:${address.port}` };
}

function isAddressInUse(error: unknown): boolean {
  return error instanceof Error && "code" in error && error.code === "EADDRINUSE";
}

async function handle(
  req: IncomingMessage,
  res: ServerResponse,
  opts: ServeOptions,
  ui: Ui,
): Promise<void> {
  try {
    const url = new URL(req.url ?? "/", LOOPBACK_ORIGIN);
    if (req.method !== "GET") {
      json(res, 405, { error: "method not allowed" });
      return;
    }
    if (url.pathname === "/api/health") {
      json(res, 200, { ok: true });
      return;
    }
    const resource = parseApiPath(url.pathname);
    if (resource !== undefined) {
      const ctx = await openReview(opts.cwd, opts.dataPath, opts.pin);
      sendSnapshot(res, 200, await renderResource(ctx, resource));
      return;
    }
    await serveUi(res, ui, url.pathname);
  } catch (error) {
    const status = error instanceof ApiError ? error.status : 500;
    const message = error instanceof Error ? error.message : String(error);
    const extra = error instanceof GitError ? { stderr: error.stderr } : {};
    json(res, status, { error: message, ...extra });
  }
}

function sendSnapshot(res: ServerResponse, status: number, snapshot: Snapshot): void {
  if (snapshot.encoding === "json") {
    json(res, status, snapshot.body);
    return;
  }
  const body = Buffer.from(snapshot.body);
  res.writeHead(status, {
    "content-type": snapshot.mediaType,
    "cache-control": "no-store",
    "content-length": body.byteLength,
  });
  res.end(body);
}

function json(res: ServerResponse, status: number, body: unknown): void {
  const payload = snapshotJson(body);
  res.writeHead(status, {
    "content-type": "application/json; charset=utf-8",
    "cache-control": "no-store",
    "content-length": Buffer.byteLength(payload),
  });
  res.end(payload);
}

async function serveFileFromRoot(res: ServerResponse, root: string, path: string): Promise<void> {
  if (!isSafePath(path)) {
    throw new ApiError(400, "invalid path");
  }
  let abs: string;
  try {
    abs = resolveInsideRoot(root, path);
  } catch {
    throw new ApiError(400, "invalid path");
  }
  if (!existsSync(abs) || !statSync(abs).isFile()) {
    throw new ApiError(404, "not found");
  }
  res.writeHead(200, { "content-type": MIME[extname(abs)] ?? "application/octet-stream" });
  createReadStream(abs).pipe(res);
}

async function serveUi(res: ServerResponse, ui: Ui, pathname: string): Promise<void> {
  const path = pathname === "/" ? "index.html" : pathname.replace(/^\/+/, "");
  // A hashed name changes with its content, so the start-up copy is right for every name it
  // holds, and it never catches a file the build is still writing. Only such a copy is safe to
  // cache forever.
  const startupAsset = pathname.startsWith("/assets/") ? ui.startup.get(path) : undefined;
  const body = startupAsset ?? (await readUiFile(ui.root, path)) ?? ui.startup.get(path);
  if (body === undefined) {
    if (ui.startup.size === 0 && !existsSync(ui.root)) {
      throw new ApiError(
        503,
        "UI is missing from this install. Reinstall comprehende from npm, or from a git checkout run `pnpm build`.",
      );
    }
    throw new ApiError(404, "not found");
  }
  res.writeHead(200, {
    "content-type": MIME[extname(path)] ?? "application/octet-stream",
    "cache-control":
      startupAsset === undefined ? "no-store" : "public, max-age=31536000, immutable",
    "content-length": body.byteLength,
  });
  res.end(body);
}

async function readUiFile(root: string, path: string): Promise<Buffer | undefined> {
  if (!isSafePath(path)) {
    throw new ApiError(400, "invalid path");
  }
  try {
    return await readFile(resolveInsideRoot(root, path));
  } catch {
    return undefined;
  }
}

/** Static file server for an exported site. No git. Used by tests to prove the folder is self-contained. */
export async function startStaticSite(root: string, port = 0): Promise<RunningServer> {
  const server = createServer((req, res) => {
    void (async () => {
      try {
        if (req.method !== "GET") {
          json(res, 405, { error: "method not allowed" });
          return;
        }
        const url = new URL(req.url ?? "/", LOOPBACK_ORIGIN);
        const relative =
          url.pathname === "/"
            ? "index.html"
            : decodeURIComponent(url.pathname.replace(/^\/+/, ""));
        await serveFileFromRoot(res, root, relative);
      } catch (error) {
        const status = error instanceof ApiError ? error.status : 500;
        const message = error instanceof Error ? error.message : String(error);
        json(res, status, { error: message });
      }
    })();
  });

  return listen(server, port);
}
