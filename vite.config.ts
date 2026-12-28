import { defineConfig, lazyPlugins } from "vite-plus";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import { fileURLToPath } from "node:url";
import { shikiLangChunks } from "./vite-shiki-langs.ts";
import { shikiThemeChunks, woff2OnlyFonts } from "./vite-ui-assets.ts";

const uiRoot = fileURLToPath(new URL("./src/ui", import.meta.url));
// Test files live outside the UI build root, so test globs anchor at the repo root.
const repoRoot = fileURLToPath(new URL("./", import.meta.url)).replaceAll("\\", "/");

export default defineConfig({
  fmt: {
    // Generator-owned schema copies. Tests require byte equality with
    // `pnpm generate:schema` output, so the formatter leaves them alone.
    ignorePatterns: [
      "src/schema/review.schema.json",
      "skills-next/comprehende/references/review.schema.json",
      "skills/comprehende/references/review.schema.json",
      ".agents/skills/comprehende/references/review.schema.json",
    ],
  },
  lint: {
    jsPlugins: [{ name: "vite-plus", specifier: "vite-plus/oxlint-plugin" }],
    rules: {
      "vite-plus/prefer-vite-plus-imports": "error",
      "typescript/no-explicit-any": "error",
      "typescript/no-floating-promises": "error",
    },
    options: { typeAware: true, typeCheck: true },
  },
  plugins: lazyPlugins(() => [
    woff2OnlyFonts(),
    react(),
    tailwindcss(),
    shikiLangChunks(),
    shikiThemeChunks(),
  ]),
  test: {
    dir: repoRoot,
    include: [`${repoRoot}src/**/*.test.ts`, `${repoRoot}scripts/**/*.test.ts`],
    // Files share one worker's module cache and globals. Vitest undoes vi stubs and spies; tests
    // must restore anything else, and inject dependencies instead of using `vi.mock`.
    isolate: false,
    restoreMocks: true,
    unstubEnvs: true,
    unstubGlobals: true,
    globalSetup: [`${repoRoot}src/test/vitest-global-setup.ts`],
    // Fixture-heavy tests (example repos, static export) outlast the default 5s timeout.
    // Windows spawns each git process about 20 times slower, and these tests spawn hundreds.
    testTimeout: process.platform === "win32" ? 180000 : 30000,
  },
  staged: {
    "*": "vp check --fix",
  },
  run: {
    tasks: {
      "build:cli": {
        command: "vp pack",
        cache: {
          output: ["dist/cli/**"],
        },
      },
      "build:ui": {
        command: "vp build",
        cache: {
          output: ["dist/ui/**"],
        },
      },
      "build:dist": {
        command: "node -e ''",
        dependsOn: ["build:cli", "build:ui"],
        cache: false,
      },
    },
  },
  // The CLI bundle. Disjoint from `dist/ui` so `vp pack` and `vp build` run and cache independently.
  pack: {
    entry: { main: `${repoRoot}src/cli/main.ts` },
    outDir: `${repoRoot}dist/cli`,
    fixedExtension: false,
    dts: false,
  },
  root: uiRoot,
  base: "./",
  resolve: {
    alias: {
      "@": uiRoot,
      // The UI highlights with the JavaScript regex engine, on the page and in the workers.
      "shiki/wasm": fileURLToPath(new URL("./src/ui/lib/no-oniguruma.ts", import.meta.url)),
      // The browser build of this module reads `document`. The Markdown worker has none.
      "decode-named-character-reference": fileURLToPath(
        import.meta.resolve("decode-named-character-reference"),
      ),
    },
  },
  optimizeDeps: {
    include: ["@pierre/diffs", "@pierre/diffs/react"],
  },
  worker: {
    format: "es",
  },
  build: {
    outDir: fileURLToPath(new URL("./dist/ui", import.meta.url)),
    emptyOutDir: true,
  },
});
