import { readFile } from "node:fs/promises";
import { join, resolve } from "node:path";
import * as z from "zod";
import { DEFAULT_SHIKI_THEMES } from "../schema/types.ts";

export const SHIKI_THEMES_FILE = "shiki-themes.json";

const manifestSchema = z.object({
  version: z.literal(1),
  /** Every syntax theme chunk, relative to the UI root. */
  chunks: z.array(z.string()),
  /** Theme id to the chunks that theme needs. */
  files: z.record(z.string(), z.array(z.string())),
});

export type ShikiThemesManifest = z.infer<typeof manifestSchema>;

const SHIKI_THEME_RE = /[/\\]@shikijs[/\\]themes[/\\]dist[/\\]([^/\\]+)\.m?js(?:\?|$)/;
const PIERRE_THEME_RE =
  /[/\\]@pierre[/\\]theme[/\\](?:dist|themes)[/\\]([^/\\]+)\.(?:m?js|json)(?:\?|$)/;

export function shikiThemeId(id: string): string | undefined {
  const match = id.match(SHIKI_THEME_RE)?.[1] ?? id.match(PIERRE_THEME_RE)?.[1];
  return match === undefined || match === "index" ? undefined : match;
}

export function parseShikiThemesManifest(input: unknown): ShikiThemesManifest | undefined {
  const parsed = manifestSchema.safeParse(input);
  return parsed.success ? parsed.data : undefined;
}

export function themeChunksToKeep(
  manifest: ShikiThemesManifest,
  themes: readonly string[],
): string[] {
  return [...new Set(themes.flatMap((theme) => manifest.files[theme] ?? []))];
}

export function unusedShikiThemeChunks(
  manifest: ShikiThemesManifest,
  themes: readonly string[] = Object.values(DEFAULT_SHIKI_THEMES),
): string[] {
  // Keep every chunk if any required theme is absent from the manifest, rather than pruning it away.
  if (themes.some((theme) => manifest.files[theme] === undefined)) return [];
  const keep = new Set(themeChunksToKeep(manifest, themes));
  return manifest.chunks.filter((chunk) => !keep.has(chunk));
}

async function loadManifest(manifestPath: string): Promise<ShikiThemesManifest | undefined> {
  try {
    const text = await readFile(manifestPath, "utf8");
    return parseShikiThemesManifest(JSON.parse(text));
  } catch {
    return undefined;
  }
}

/** Absolute paths under `uiRoot` (chunks and `.map` siblings) for syntax themes the export does not use. */
export async function unusedShikiThemeChunkPaths(
  uiRoot: string,
  themes: readonly string[] = Object.values(DEFAULT_SHIKI_THEMES),
): Promise<Set<string>> {
  const manifest = await loadManifest(join(uiRoot, SHIKI_THEMES_FILE));
  if (!manifest) return new Set();

  const unusedPaths = new Set<string>();
  for (const chunk of unusedShikiThemeChunks(manifest, themes)) {
    const absPath = resolve(uiRoot, chunk);
    unusedPaths.add(absPath);
    unusedPaths.add(`${absPath}.map`);
  }
  return unusedPaths;
}
