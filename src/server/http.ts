import { createReadStream, existsSync, statSync } from "node:fs";
import { open, readdir } from "node:fs/promises";
import { createServer, type IncomingMessage, type Server, type ServerResponse } from "node:http";
import { extname, join, relative, sep } from "node:path";
import { openReview, pinReviewSource, renderResource, snapshotJson } from "../api/live.ts";
import { isSafePath, parseApiPath } from "../api/paths.ts";
import { ApiError } from "../api/types.ts";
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

export type RunningServer = { server: Server; port: number; url: string };

const LOOPBACK = "127.0.0.1";
/** How many ports from the requested one serve tries before it gives up. */
const MAX_PORT_ATTEMPTS = 20;

const MIME_TYPES: Record<string, string> = {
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

function sendBytes(
  res: ServerResponse,
  status: number,
  contentType: string,
  body: Buffer | string,
  cacheControl: string,
): void {
  res.writeHead(status, {
    "content-type": contentType,
    "cache-control": cacheControl,
    "content-length": typeof body === "string" ? Buffer.byteLength(body) : body.byteLength,
  });
  res.end(body);
}

function sendJson(res: ServerResponse, status: number, body: unknown): void {
  sendBytes(res, status, "application/json; charset=utf-8", snapshotJson(body), "no-store");
}

/**
 * Returns undefined for a file that is missing, empty, or grew while we read it:
 * a build truncates each file before it writes it.
 */
async function readWholeFile(absolutePath: string): Promise<Buffer | undefined> {
  let handle;
  try {
    handle = await open(absolutePath);
    const body = await handle.readFile();
    const { size } = await handle.stat();
    return body.length > 0 && body.length === size ? body : undefined;
  } catch {
    return undefined;
  } finally {
    await handle?.close();
  }
}

/** Skips what a running build removes or is still writing, so `serve` can start mid-build. */
async function readUiAssets(root: string): Promise<Map<string, Buffer>> {
  const assets = new Map<string, Buffer>();
  let entries;
  try {
    entries = await readdir(root, { recursive: true, withFileTypes: true });
  } catch {
    return assets;
  }

  for (const entry of entries) {
    if (!entry.isFile()) continue;
    const absolutePath = join(entry.parentPath, entry.name);
    const body = await readWholeFile(absolutePath);
    if (body) assets.set(relative(root, absolutePath).split(sep).join("/"), body);
  }
  return assets;
}

function listenOnce(server: Server, port: number): Promise<void> {
  return new Promise((resolve, reject) => {
    const onError = (error: Error) => {
      server.off("listening", onListening);
      reject(error);
    };
    const onListening = () => {
      server.off("error", onError);
      resolve();
    };
    server.once("error", onError);
    server.once("listening", onListening);
    server.listen(port, LOOPBACK);
  });
}

function isAddressInUse(error: unknown): boolean {
  return error instanceof Error && "code" in error && error.code === "EADDRINUSE";
}

async function bindLoopbackPort(server: Server, port: number): Promise<number> {
  for (let attempt = 0; ; attempt++) {
    try {
      await listenOnce(server, port + attempt);
      break;
    } catch (error) {
      const canRetry = port !== 0 && attempt + 1 < MAX_PORT_ATTEMPTS && isAddressInUse(error);
      if (!canRetry) throw error;
    }
  }

  const address = server.address();
  if (!address || typeof address === "string") {
    throw new Error(`server failed to bind ${LOOPBACK}`);
  }
  return address.port;
}

async function startGetServer(
  tag: string,
  port: number,
  handler: (url: URL, res: ServerResponse) => Promise<void>,
): Promise<RunningServer> {
  const server = createServer((req: IncomingMessage, res: ServerResponse) => {
    void (async () => {
      try {
        if (req.method !== "GET") {
          sendJson(res, 405, { error: "method not allowed" });
          return;
        }
        await handler(new URL(req.url ?? "/", `http://${LOOPBACK}`), res);
      } catch (error) {
        const status = error instanceof ApiError ? error.status : 500;
        const message = error instanceof Error ? error.message : String(error);
        if (status >= 500) {
          console.error(
            `[${tag}] ${req.method ?? "GET"} ${req.url ?? "/"} -> ${status}: ${message}`,
          );
        }
        sendJson(res, status, {
          error: message,
          ...(error instanceof GitError ? { stderr: error.stderr } : {}),
        });
      }
    })();
  });

  const boundPort = await bindLoopbackPort(server, port);
  return { server, port: boundPort, url: `http://${LOOPBACK}:${boundPort}` };
}

/**
 * Serve reads the UI from disk, so a rebuild shows on reload. `pnpm build`
 * empties `dist/ui` and writes every file again, so a file missing on disk,
 * and every `/assets/` name, comes from the copy read at start when it has
 * one: the build window and a page that still asks for old chunks both keep
 * working.
 */
async function serveUi(
  url: URL,
  res: ServerResponse,
  uiRoot: string,
  startupAssets: ReadonlyMap<string, Buffer>,
): Promise<void> {
  const relativePath = url.pathname === "/" ? "index.html" : url.pathname.replace(/^\/+/, "");
  const cachedAsset = url.pathname.startsWith("/assets/")
    ? startupAssets.get(relativePath)
    : undefined;

  let diskAsset: Buffer | undefined;
  if (!cachedAsset) {
    if (!isSafePath(relativePath)) throw new ApiError(400, "invalid path");
    try {
      diskAsset = await readWholeFile(resolveInsideRoot(uiRoot, relativePath));
    } catch {}
  }

  const body = cachedAsset ?? diskAsset ?? startupAssets.get(relativePath);
  if (!body) {
    if (startupAssets.size === 0 && !existsSync(uiRoot)) {
      throw new ApiError(
        503,
        "UI is missing from this install. Reinstall comprehende from npm, or from a git checkout run `pnpm build`.",
      );
    }
    throw new ApiError(404, "not found");
  }

  const contentType = MIME_TYPES[extname(relativePath)] ?? "application/octet-stream";
  // A hashed name changes with its content, so the start-up copy is right for every name it
  // holds, and safe to cache forever. A disk read can still race a write, so it gets no-store.
  const cacheControl = cachedAsset ? "public, max-age=31536000, immutable" : "no-store";
  sendBytes(res, 200, contentType, body, cacheControl);
}

/** Starts on `opts.port`, or on the next free port when it is taken. `port: 0` picks any free port. */
export async function startServer(options: ServeOptions): Promise<RunningServer> {
  const uiRoot = options.uiRoot ?? join(findPackageRoot(), "dist/ui");
  const [startupAssets, pin] = await Promise.all([
    readUiAssets(uiRoot),
    options.pin ?? pinReviewSource(options.cwd, options.dataPath),
  ]);

  return startGetServer("serve", options.port, async (url, res) => {
    if (url.pathname === "/api/health") {
      sendJson(res, 200, { ok: true });
      return;
    }

    const resource = parseApiPath(url.pathname);
    if (resource) {
      const ctx = await openReview(options.cwd, options.dataPath, pin);
      const snapshot = await renderResource(ctx, resource);
      if (snapshot.encoding === "json") {
        sendJson(res, 200, snapshot.body);
      } else {
        sendBytes(res, 200, snapshot.mediaType, Buffer.from(snapshot.body), "no-store");
      }
      return;
    }

    await serveUi(url, res, uiRoot, startupAssets);
  });
}

/** Static file server for an exported site. No git. Used by tests to prove the folder is self-contained. */
export function startStaticSite(root: string, port = 0): Promise<RunningServer> {
  return startGetServer("static", port, async (url, res) => {
    const relativePath =
      url.pathname === "/" ? "index.html" : decodeURIComponent(url.pathname.replace(/^\/+/, ""));
    if (!isSafePath(relativePath)) throw new ApiError(400, "invalid path");

    let absolutePath: string;
    try {
      absolutePath = resolveInsideRoot(root, relativePath);
    } catch {
      throw new ApiError(400, "invalid path");
    }

    if (!existsSync(absolutePath) || !statSync(absolutePath).isFile()) {
      throw new ApiError(404, "not found");
    }

    const contentType = MIME_TYPES[extname(absolutePath)] ?? "application/octet-stream";
    res.writeHead(200, { "content-type": contentType });
    createReadStream(absolutePath).pipe(res);
  });
}
