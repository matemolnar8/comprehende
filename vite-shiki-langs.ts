import { EXTENSION_TO_FILE_FORMAT } from "@pierre/diffs";
import { bundledLanguagesInfo } from "shiki/langs";
import type { Plugin, Rolldown } from "vite";
import { SHIKI_LANGS_FILE, shikiLangId, type ShikiLangsManifest } from "./src/api/shiki-langs.ts";

export function shikiLangChunks(): Plugin {
  return {
    name: "shiki-lang-chunks",
    outputOptions: splitChunks("shiki-lang", shikiLangId),
    generateBundle(_options, bundle) {
      const chunkImports = new Map<string, string[]>();
      const langFiles = new Map<string, string>();
      for (const [fileName, item] of Object.entries(bundle)) {
        if (item.type !== "chunk") {
          continue;
        }
        chunkImports.set(fileName, [...item.imports]);
        for (const moduleId of item.moduleIds) {
          const lang = shikiLangId(moduleId);
          if (lang !== undefined) {
            langFiles.set(lang, fileName);
          }
        }
      }

      // A second name for a language, such as zsh for shellscript, has no module of its own.
      // It loads the chunk of the language it names.
      for (const info of bundledLanguagesInfo) {
        const fileName = langFiles.get(info.id);
        if (fileName === undefined) {
          continue;
        }
        for (const alias of info.aliases ?? []) {
          if (!langFiles.has(alias)) {
            langFiles.set(alias, fileName);
          }
        }
      }

      const chunks = [...new Set(langFiles.values())];
      if (chunks.length === 0) {
        return;
      }
      const langChunkSet = new Set(chunks);
      const files: Record<string, string[]> = {};
      for (const [lang, fileName] of langFiles) {
        files[lang] = chunkClosure(fileName, chunkImports, langChunkSet);
      }

      // The Pierre map types values as possibly undefined; the manifest only
      // keeps defined lookups, matching what parseShikiLangsManifest accepts.
      const lookup: Record<string, string> = {};
      for (const [extension, language] of Object.entries(EXTENSION_TO_FILE_FORMAT)) {
        if (language !== undefined) {
          lookup[extension] = language;
        }
      }

      const manifest: ShikiLangsManifest = {
        version: 1,
        chunks,
        files,
        lookup,
      };
      this.emitFile({
        type: "asset",
        fileName: SHIKI_LANGS_FILE,
        source: `${JSON.stringify(manifest)}\n`,
      });
    },
  };
}

/** Puts each module that `idOf` names in a chunk of its own, called `<prefix>-<id>`. */
export function splitChunks(prefix: string, idOf: (moduleId: string) => string | undefined) {
  return (options: Rolldown.OutputOptions): Rolldown.OutputOptions => {
    const previous = typeof options.codeSplitting === "object" ? options.codeSplitting : {};
    options.codeSplitting = {
      ...previous,
      includeDependenciesRecursively: false,
      groups: [
        {
          debugName: `${prefix}s`,
          test: (moduleId) => idOf(moduleId) !== undefined,
          name(moduleId) {
            const id = idOf(moduleId);
            return id === undefined ? undefined : `${prefix}-${id}`;
          },
        },
        ...(previous.groups ?? []),
      ],
    };
    return options;
  };
}

export function chunkClosure(
  start: string,
  chunkImports: ReadonlyMap<string, readonly string[]>,
  targetChunks: ReadonlySet<string>,
): string[] {
  const kept: string[] = [];
  const seen = new Set<string>();
  const stack = [start];
  while (stack.length > 0) {
    const current = stack.pop();
    if (current === undefined || seen.has(current)) {
      continue;
    }
    seen.add(current);
    if (targetChunks.has(current)) {
      kept.push(current);
    }
    for (const imported of chunkImports.get(current) ?? []) {
      stack.push(imported);
    }
  }
  return kept;
}
