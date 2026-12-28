#!/usr/bin/env node

import { spawn } from "node:child_process";
import type { Server } from "node:http";
import { homedir } from "node:os";
import { join } from "node:path";
import {
  openReview,
  pinReviewSource,
  readPreviousDiff,
  reviewProblems,
  type FullReviewContext,
} from "../api/live.ts";
import { exportStaticSite } from "../api/snapshot.ts";
import { loadThemes, THEME_FILE } from "../api/theme.ts";
import { assertWorkTree, readRepoIdentity } from "../git/repo.ts";
import { readPackageVersion } from "../package-root.ts";
import { resolveDataPath } from "../review/load.ts";
import {
  checkThemeContrast,
  formatContrastFailure,
  formatUncheckedContrastPair,
} from "../schema/theme.ts";
import { startServer } from "../server/http.ts";
import { commandUsage, parseArgv, USAGE } from "./args.ts";
import {
  cmdDigest,
  cmdPregroup,
  cmdRefresh,
  cmdReview,
  cmdShow,
  cmdValidate,
  resolveOutPath,
  sourceDrift,
} from "./commands.ts";

type RunOptions = { cwd?: string };

function reportReviewWarnings(
  ctx: FullReviewContext,
  live: { baseSha: string; headSha: string },
  dataPath: string,
  note: string,
): void {
  const drift = sourceDrift(ctx.document.source, live, dataPath);
  if (drift) console.error(drift);

  const problems = reviewProblems(ctx);
  if (problems.length > 0) {
    console.error(`coverage issues (${note}):\n${problems.join("\n\n")}`);
  }
}

function waitForShutdown(server: Server): Promise<void> {
  return new Promise((resolve) => {
    const stop = () => {
      server.close(() => resolve());
    };
    process.on("SIGINT", stop);
    process.on("SIGTERM", stop);
    server.on("close", () => resolve());
  });
}

async function runThemeCheck(cwd: string): Promise<void> {
  const home = homedir();
  const { root } = await readRepoIdentity(cwd);
  const loaded = await loadThemes(root, home);

  if (loaded.length === 0) {
    console.log(`no theme  looked for ${join(root, THEME_FILE)} and ${join(home, THEME_FILE)}`);
    return;
  }

  for (const entry of loaded) {
    console.log(`ok  ${entry.source}  ${entry.path}`);
    const contrast = checkThemeContrast(entry.theme);
    if (contrast.failures.length === 0 && contrast.unchecked.length === 0) continue;

    const lines = [
      ...contrast.failures.map((failure) => `  ${formatContrastFailure(failure)}`),
      ...contrast.unchecked.map((pair) => `  ${formatUncheckedContrastPair(pair)}`),
    ];
    console.error(`contrast warning  ${entry.source}  ${entry.path}\n${lines.join("\n")}`);
  }
}

export async function run(argv: string[], options?: RunOptions): Promise<number> {
  const request = parseArgv(argv, options?.cwd);

  if (request.kind === "help") {
    console.log(request.command ? commandUsage(request.command) : USAGE);
    return 0;
  }
  if (request.kind === "version") {
    console.log(readPackageVersion());
    return 0;
  }
  if (request.kind === "error") {
    console.error(request.message);
    return 1;
  }

  try {
    await assertWorkTree(request.cwd);

    switch (request.command) {
      case "review": {
        const dataPath = resolveDataPath(request.data, request.cwd);
        const { index } = await cmdReview(request.cwd, dataPath, request.base, request.head);
        const pathCount = new Set(index.hunks.map((hunk) => hunk.path)).size;

        console.log(dataPath);
        console.error(
          `wrote skeleton  ${pathCount} paths  ${index.hunks.length} hunks  stub prose`,
        );
        if (index.skipped.length > 0) console.error(`skipped ${index.skipped.length}`);
        console.error(
          `Fill title, summary, groups, attention, and lookFor. Then:\n  comprehende validate --data ${dataPath}\n  comprehende serve --data ${dataPath}\n  comprehende export --data ${dataPath} --out <dir>`,
        );
        return 0;
      }

      case "validate": {
        const dataPath = resolveDataPath(request.data, request.cwd);
        const { document, assignedHunks } = await cmdValidate(request.cwd, dataPath);
        console.log(
          `ok  ${document.groups.length} groups  ${assignedHunks} hunk refs  ${dataPath}`,
        );
        return 0;
      }

      case "serve": {
        const dataPath = resolveDataPath(request.data, request.cwd);
        const pin = await pinReviewSource(request.cwd, dataPath);
        const ctx = await openReview(request.cwd, dataPath, pin);

        reportReviewWarnings(
          ctx,
          pin,
          dataPath,
          "serve continues; git wins, unassigned/stale are visible",
        );

        const running = await startServer({ cwd: request.cwd, dataPath, port: request.port, pin });
        const url = ctx.previous ? `${running.url}/#changes` : running.url;

        console.log(url);
        if (request.port !== 0 && running.port !== request.port) {
          console.error(`port ${request.port} is in use; serving on ${running.port}`);
        }
        console.error(`serving ${dataPath}  cwd=${request.cwd}  localhost only`);
        for (const themeEntry of ctx.themes) {
          console.error(`theme ${themeEntry.source}  ${themeEntry.path}`);
        }
        if (request.open) openUrl(url);

        const stopped = waitForShutdown(running.server);
        // Starts the previous diff before the page asks; the page's request shares this read.
        // The page repeats a failed read and handles the error, so this one stays silent.
        void readPreviousDiff(ctx).catch(() => {});
        await stopped;
        return 0;
      }

      case "export": {
        const dataPath = resolveDataPath(request.data, request.cwd);
        const result = await exportStaticSite({
          cwd: request.cwd,
          dataPath,
          outDir: resolveOutPath(request.out, request.cwd),
        });

        reportReviewWarnings(
          result.ctx,
          result.ctx.resolved,
          dataPath,
          "exported anyway; git wins, unassigned/stale are visible",
        );

        console.log(result.outDir);
        console.error(
          `exported ${dataPath}  ${result.apiFiles.length} api files  no git in the folder`,
        );
        for (const themeEntry of result.ctx.themes) {
          console.error(`theme ${themeEntry.source}  ${themeEntry.path}`);
        }
        return 0;
      }

      case "digest": {
        console.log(await cmdDigest(request.cwd, request.base, request.head));
        return 0;
      }

      case "show": {
        console.log(await cmdShow(request.cwd, request.base, request.head, request.show));
        return 0;
      }

      case "refresh": {
        const dataPath = resolveDataPath(request.data, request.cwd);
        const { document, report, changed } = await cmdRefresh(
          request.cwd,
          dataPath,
          request.base,
          request.head,
        );
        console.log(report);
        if (changed) {
          console.error(
            `wrote ${dataPath}  ${document.groups.length} groups  previous review in ${document.previous}\nCheck the prose of the groups named above against their new hunks. Then:\n  comprehende validate --data ${dataPath}`,
          );
        }
        return 0;
      }

      case "theme": {
        await runThemeCheck(request.cwd);
        return 0;
      }

      case "pregroup": {
        const dataPath = resolveDataPath(request.data, request.cwd);
        const { document, digest } = await cmdPregroup(
          request.cwd,
          dataPath,
          request.base,
          request.head,
          { digest: request.digest },
        );
        console.log(digest ?? dataPath);
        const pathPrefix = digest !== undefined ? `${dataPath}  ` : "";
        console.error(
          `wrote draft  ${pathPrefix}${document.groups.length} groups  stub prose\nAccept, split, and write the prose. Then:\n  comprehende validate --data ${dataPath}`,
        );
        return 0;
      }
    }
  } catch (error) {
    console.error(error instanceof Error ? error.message : String(error));
    return 1;
  }
}

function browserCommand(url: string): { command: string; args: string[] } {
  if (process.platform === "darwin") return { command: "open", args: [url] };
  if (process.platform === "win32") return { command: "cmd", args: ["/c", "start", "", url] };
  return { command: "xdg-open", args: [url] };
}

function openUrl(url: string): void {
  const { command, args } = browserCommand(url);
  const opener = spawn(command, args, { stdio: "ignore", detached: true });
  const reportFailure = () => {
    console.error(`could not open a browser (${command}); open ${url}`);
  };

  opener.on("error", reportFailure);
  opener.on("exit", (code) => {
    if (code !== 0) reportFailure();
  });
  opener.unref();
}

// Node before 24.2 leaves import.meta.main undefined; without this the CLI would exit 0 silently.
if (import.meta.main === undefined) {
  console.error(`comprehende requires Node.js 24.2 or later (this is ${process.version})`);
  process.exitCode = 1;
} else if (import.meta.main) {
  process.exitCode = await run(process.argv.slice(2));
}
