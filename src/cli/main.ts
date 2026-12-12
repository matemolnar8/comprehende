#!/usr/bin/env node

import { spawn } from "node:child_process";
import { homedir } from "node:os";
import { join } from "node:path";
import { parseArgv, USAGE } from "./args.ts";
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
import { resolveDataPath } from "../review/load.ts";
import { exportStaticSite } from "../api/snapshot.ts";
import { openReview, pinReviewSource, reviewProblems } from "../api/live.ts";
import { loadThemes, THEME_FILE, type LoadedTheme } from "../api/theme.ts";
import {
  checkThemeContrast,
  formatContrastFailure,
  formatUncheckedContrastPair,
} from "../schema/theme-contrast.ts";
import { assertWorkTree, readRepoIdentity } from "../git/repo.ts";
import { readPackageVersion } from "../package-root.ts";
import { startServer } from "../server/http.ts";
import type { ReviewDocument } from "../schema/types.ts";

export type RunOptions = {
  cwd?: string;
  home?: string;
};

export async function run(argv: string[], options?: RunOptions): Promise<number> {
  const request = parseArgv(argv, options?.cwd);
  if (request.kind === "help") {
    console.log(USAGE);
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
        const paths = new Set(index.hunks.map((hunk) => hunk.path)).size;
        console.log(dataPath);
        console.error(`wrote skeleton  ${paths} paths  ${index.hunks.length} hunks  stub prose`);
        if (index.skipped.length > 0) {
          console.error(`skipped ${index.skipped.length}`);
        }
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
        warnDrift(ctx.document, pin, dataPath);
        warnReview(ctx, "serve continues; git wins, unassigned/stale are visible");
        const running = await startServer({ cwd: request.cwd, dataPath, port: request.port, pin });
        console.log(running.url);
        if (request.port !== 0 && running.port !== request.port) {
          console.error(`port ${request.port} is in use; serving on ${running.port}`);
        }
        console.error(`serving ${dataPath}  cwd=${request.cwd}  localhost only`);
        noteThemes(ctx.themes);
        if (request.open) {
          openUrl(running.url);
        }
        await waitForClose(running.server);
        return 0;
      }
      case "export": {
        const dataPath = resolveDataPath(request.data, request.cwd);
        const outDir = resolveOutPath(request.out, request.cwd);
        const result = await exportStaticSite({ cwd: request.cwd, dataPath, outDir });
        warnDrift(result.ctx.document, result.ctx.resolved, dataPath);
        warnReview(result.ctx, "exported anyway; git wins, unassigned/stale are visible");
        console.log(result.outDir);
        console.error(
          `exported ${dataPath}  ${result.apiFiles.length} api files  no git in the folder`,
        );
        noteThemes(result.ctx.themes);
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
        const home = options?.home ?? homedir();
        const { root } = await readRepoIdentity(request.cwd);
        const loaded = await loadThemes(root, home);
        if (loaded.length === 0) {
          console.log(
            `no theme  looked for ${join(root, THEME_FILE)} and ${join(home, THEME_FILE)}`,
          );
          return 0;
        }
        let failed = false;
        for (const entry of loaded) {
          const report = checkThemeContrast(entry.theme);
          if (report.failures.length > 0) {
            failed = true;
            const lines = report.failures.map((failure) => `  ${formatContrastFailure(failure)}`);
            for (const pair of report.unchecked) {
              lines.push(`  ${formatUncheckedContrastPair(pair)}`);
            }
            console.error(`contrast failed  ${entry.source}  ${entry.path}\n${lines.join("\n")}`);
          } else {
            console.log(`ok  ${entry.source}  ${entry.path}`);
            if (report.unchecked.length > 0) {
              const lines = report.unchecked.map(
                (pair) => `  ${formatUncheckedContrastPair(pair)}`,
              );
              console.error(`unchecked  ${entry.source}  ${entry.path}\n${lines.join("\n")}`);
            }
          }
        }
        return failed ? 1 : 0;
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
        if (digest !== undefined) {
          console.log(digest);
          console.error(
            `wrote draft  ${dataPath}  ${document.groups.length} groups  stub prose\nAccept, split, and write the prose. Then:\n  comprehende validate --data ${dataPath}`,
          );
        } else {
          console.log(dataPath);
          console.error(
            `wrote draft  ${document.groups.length} groups  stub prose\nAccept, split, and write the prose. Then:\n  comprehende validate --data ${dataPath}`,
          );
        }
        return 0;
      }
    }
  } catch (error) {
    console.error(error instanceof Error ? error.message : String(error));
    return 1;
  }
}

function warnDrift(
  document: ReviewDocument,
  live: { baseSha: string; headSha: string },
  dataPath: string,
): void {
  const drift = sourceDrift(document.source, live, dataPath);
  if (drift !== undefined) {
    console.error(drift);
  }
}

function warnReview(ctx: Parameters<typeof reviewProblems>[0], note: string): void {
  const problems = reviewProblems(ctx);
  if (problems.length > 0) {
    console.error(`coverage issues (${note}):\n${problems.join("\n\n")}`);
  }
}

function noteThemes(themes: LoadedTheme[]): void {
  for (const theme of themes) {
    console.error(`theme ${theme.source}  ${theme.path}`);
  }
}

function waitForClose(server: {
  close: (cb: (error?: Error) => void) => void;
  on: (event: string, cb: () => void) => void;
}): Promise<void> {
  return new Promise((resolve) => {
    const shutdown = (): void => {
      server.close(() => resolve());
    };
    process.on("SIGINT", shutdown);
    process.on("SIGTERM", shutdown);
    server.on("close", () => resolve());
  });
}

function openUrl(url: string): void {
  const command =
    process.platform === "darwin" ? "open" : process.platform === "win32" ? "cmd" : "xdg-open";
  const args = process.platform === "win32" ? ["/c", "start", "", url] : [url];
  const opener = spawn(command, args, { stdio: "ignore", detached: true });
  const fail = (): void => console.error(`could not open a browser (${command}); open ${url}`);
  opener.on("error", fail);
  opener.on("exit", (code) => {
    if (code !== 0) {
      fail();
    }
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
