import { basename } from "node:path";
import type { Plugin } from "vite";
import {
  SHIKI_THEMES_FILE,
  shikiThemeId,
  type ShikiThemesManifest,
} from "./src/api/shiki-themes.ts";
import { chunkClosure } from "./vite-shiki-langs.ts";

const FONTSOURCE_CSS_RE = /[/\\]@fontsource[/\\].*\.css(?:\?|$)/;
const WOFF_FALLBACK_RE = /,\s*url\([^)]+\.woff\)\s*format\(['"]woff['"]\)/g;
const ONIGURUMA_WASM_RE =
  /[/\\](?:@shikijs[/\\]engine-oniguruma[/\\]|shiki[/\\]dist[/\\]wasm\.m?js)/;
const WASM_CHUNK_NAME_RE = /(?:^|\/)wasm-[A-Za-z0-9_-]+\.js$/;

/** Drops legacy `.woff` fallbacks from `@fontsource` CSS so builds ship `.woff2` only. */
export function woff2OnlyFonts(): Plugin {
  return {
    name: "woff2-only-fonts",
    enforce: "pre",
    transform(code, id) {
      if (!FONTSOURCE_CSS_RE.test(id)) return;
      const next = code.replace(WOFF_FALLBACK_RE, "");
      return next === code ? undefined : { code: next, map: null };
    },
  };
}

/** Splits each Shiki / Pierre syntax theme into its own chunk and writes `shiki-themes.json` for export pruning. */
export function shikiThemeChunks(): Plugin {
  return {
    name: "shiki-theme-chunks",
    outputOptions(options) {
      const previous = options.codeSplitting;
      const previousGroups =
        typeof previous === "object" && previous !== null ? (previous.groups ?? []) : [];
      options.codeSplitting = {
        ...(typeof previous === "object" && previous !== null ? previous : {}),
        includeDependenciesRecursively: false,
        groups: [
          {
            debugName: "shiki-themes",
            test: (id) => shikiThemeId(id) !== undefined,
            name(id) {
              const theme = shikiThemeId(id);
              return theme === undefined ? undefined : `shiki-theme-${theme}`;
            },
          },
          ...previousGroups,
        ],
      };
      return options;
    },
    generateBundle(_options, bundle) {
      const chunkImports = new Map<string, string[]>();
      const themeFiles = new Map<string, string>();
      for (const [fileName, item] of Object.entries(bundle)) {
        if (item.type !== "chunk") continue;
        chunkImports.set(fileName, [...item.imports]);
        for (const moduleId of item.moduleIds) {
          const theme = shikiThemeId(moduleId);
          if (theme !== undefined) {
            themeFiles.set(theme, fileName);
          }
        }
      }

      const chunks = [...new Set(themeFiles.values())];
      if (chunks.length === 0) return;

      const themeChunkSet = new Set(chunks);
      const files: Record<string, string[]> = {};
      for (const [theme, fileName] of themeFiles) {
        files[theme] = chunkClosure(fileName, chunkImports, themeChunkSet);
      }

      const manifest: ShikiThemesManifest = {
        version: 1,
        chunks,
        files,
      };
      this.emitFile({
        type: "asset",
        fileName: SHIKI_THEMES_FILE,
        source: `${JSON.stringify(manifest)}\n`,
      });
    },
  };
}

/**
 * Main and worker builds both emit an identical ~608 KB Oniguruma `wasm-*.js` chunk that differs
 * only in its leading `var` vs `const` declaration. Point worker imports at the main chunk and drop
 * the duplicate when their bodies match byte for byte.
 */
export function dedupeOnigurumaWasm(): Plugin {
  return {
    name: "dedupe-oniguruma-wasm",
    enforce: "post",
    generateBundle(_options, bundle) {
      const mainEntry = Object.entries(bundle).find(
        ([fileName, item]) =>
          item.type === "chunk" &&
          WASM_CHUNK_NAME_RE.test(fileName) &&
          item.moduleIds.some((id) => ONIGURUMA_WASM_RE.test(id)),
      );
      if (mainEntry === undefined || mainEntry[1].type !== "chunk") return;

      const [mainFile, mainChunk] = mainEntry;
      const mainBody = normalizeWasmLead(mainChunk.code);
      if (mainBody === undefined) return;
      const mainBase = basename(mainFile);

      const duplicates: { fileName: string; base: string }[] = [];
      for (const [fileName, item] of Object.entries(bundle)) {
        if (fileName === mainFile || !WASM_CHUNK_NAME_RE.test(fileName)) continue;
        const source =
          item.type === "chunk"
            ? item.code
            : typeof item.source === "string"
              ? item.source
              : Buffer.from(item.source).toString("utf8");
        if (normalizeWasmLead(source) === mainBody) {
          duplicates.push({ fileName, base: basename(fileName) });
        }
      }
      if (duplicates.length === 0) return;

      for (const dup of duplicates) {
        for (const [fileName, item] of Object.entries(bundle)) {
          if (fileName === dup.fileName || !fileName.endsWith(".js")) continue;
          if (item.type === "chunk") {
            if (item.code.includes(dup.base)) {
              item.code = item.code.replaceAll(dup.base, mainBase);
            }
          } else {
            const text =
              typeof item.source === "string"
                ? item.source
                : Buffer.from(item.source).toString("utf8");
            if (text.includes(dup.base)) {
              item.source = text.replaceAll(dup.base, mainBase);
            }
          }
        }
        delete bundle[dup.fileName];
        delete bundle[`${dup.fileName}.map`];
      }
    },
  };
}

function normalizeWasmLead(code: string): string | undefined {
  const match = code.match(/^(?:var|let|const) /);
  return match === null ? undefined : code.slice(match[0].length);
}
