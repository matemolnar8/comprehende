import { existsSync } from "node:fs";
import { readFile } from "node:fs/promises";
import { join, resolve } from "node:path";
import * as z from "zod";
import { fenceLanguage } from "./markdown.ts";

export const SHIKI_LANGS_FILE = "shiki-langs.json";

const SKIP_LANGS = new Set(["text", "ansi"]);

const manifestSchema = z.object({
  version: z.literal(1),
  /** Every highlighter chunk, relative to the UI root. */
  chunks: z.array(z.string()),
  /** Language id to the chunks that language needs, including static embeds. */
  files: z.record(z.string(), z.array(z.string())),
  /** Pierre filename and extension map. Same lookup the UI uses. */
  lookup: z.record(z.string(), z.string()),
});

export type ShikiLangsManifest = z.infer<typeof manifestSchema>;

export const shikiLangId = (id: string) =>
  id.match(/[/\\]@shikijs[/\\]langs[/\\]dist[/\\]([^/\\]+)\.m?js(?:\?|$)/)?.[1];

export function parseShikiLangsManifest(input: unknown): ShikiLangsManifest | undefined {
  const parsed = manifestSchema.safeParse(input);
  return parsed.success ? parsed.data : undefined;
}

export function highlightLangFromPath(
  path: string,
  lookup: Record<string, string>,
): string | undefined {
  const fileName = path.split(/[/\\]/).pop() ?? path;
  if (lookup[fileName] !== undefined) return lookup[fileName];

  const compoundExt = fileName.match(/\.([^/\\]+\.[^/\\]+)$/)?.[1];
  if (compoundExt !== undefined && lookup[compoundExt] !== undefined) {
    return lookup[compoundExt];
  }

  const ext = fileName.match(/\.([^.]+)$/)?.[1];
  return ext !== undefined ? lookup[ext] : undefined;
}

export function highlightLangsForPaths(
  paths: readonly string[],
  lookup: Record<string, string>,
): string[] {
  const langs = new Set<string>();
  for (const path of paths) {
    const lang = highlightLangFromPath(path, lookup);
    if (lang !== undefined && !SKIP_LANGS.has(lang)) langs.add(lang);
  }
  return [...langs];
}

export function highlightPathsFromFiles(
  files: readonly { path: string; oldPath?: string }[],
): string[] {
  return files.flatMap((file) => (file.oldPath ? [file.path, file.oldPath] : [file.path]));
}

export function chunksToKeep(manifest: ShikiLangsManifest, langs: readonly string[]): string[] {
  return [...new Set(langs.flatMap((lang) => manifest.files[lang] ?? []))];
}

function unusedHighlighterChunks(
  manifest: ShikiLangsManifest,
  paths: readonly string[],
  fences: readonly string[] = [],
): string[] {
  const fenceLangs = fences.flatMap((info) => {
    const lang = fenceLanguage(info, manifest.lookup);
    return lang !== undefined ? [lang] : [];
  });
  const usedLangs = [...highlightLangsForPaths(paths, manifest.lookup), ...fenceLangs];
  const keep = new Set(chunksToKeep(manifest, usedLangs));
  return manifest.chunks.filter((chunk) => !keep.has(chunk));
}

async function loadManifest(manifestPath: string): Promise<ShikiLangsManifest | undefined> {
  if (!existsSync(manifestPath)) return undefined;
  return parseShikiLangsManifest(JSON.parse(await readFile(manifestPath, "utf8")));
}

/** Absolute paths of the chunks and their `.map` siblings. */
export const chunkFilePaths = (uiRoot: string, chunks: readonly string[]) =>
  new Set(chunks.map((chunk) => resolve(uiRoot, chunk)).flatMap((path) => [path, `${path}.map`]));

/** Absolute paths under `uiRoot` (chunks and `.map` siblings) that this diff does not need. */
export async function unusedHighlighterChunkPaths(
  uiRoot: string,
  paths: readonly string[],
  fences: readonly string[] = [],
): Promise<Set<string>> {
  const manifest = await loadManifest(join(uiRoot, SHIKI_LANGS_FILE));
  if (!manifest) return new Set();

  return chunkFilePaths(uiRoot, unusedHighlighterChunks(manifest, paths, fences));
}
