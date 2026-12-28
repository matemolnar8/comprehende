import type { Plugin } from "vite";
import {
  SHIKI_THEMES_FILE,
  shikiThemeId,
  type ShikiThemesManifest,
} from "./src/api/shiki-themes.ts";
import { chunkClosure, splitChunks } from "./vite-shiki-langs.ts";

const FONTSOURCE_CSS_RE = /[/\\]@fontsource[/\\].*\.css(?:\?|$)/;
const WOFF_FALLBACK_RE = /,\s*url\([^)]+\.woff\)\s*format\(['"]woff['"]\)/g;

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
    outputOptions: splitChunks("shiki-theme", shikiThemeId),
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
