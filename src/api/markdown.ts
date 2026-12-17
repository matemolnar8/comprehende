/** MDX holds JSX, which a Markdown parser reads as text. It stays a source diff. */
export const isMarkdownPath = (path: string) => /\.(md|markdown|mdc)$/i.test(path);

/**
 * The highlighter language a code fence names. A fence names a file extension (`ts`) or a language
 * (`typescript`), so the lookup from extension to language answers both.
 */
export function fenceLanguage(
  info: string,
  lookup: Readonly<Record<string, string | undefined>>,
): string | undefined {
  const normalized = info.toLowerCase();
  if (lookup[normalized] !== undefined) return lookup[normalized];
  if (Object.values(lookup).includes(normalized)) return normalized;
  return undefined;
}

const REPO_ORIGIN = "https://repository.invalid";

/**
 * The repository path that a file means by a relative address, such as `../img/a.png` in
 * `docs/guide/x.md`. A leading `/` is the root of the repository. Undefined for a web address.
 */
export function repositoryPath(target: string, from: string): string | undefined {
  try {
    const encodedBase = from.split("/").map(encodeURIComponent).join("/");
    const url = new URL(target, `${REPO_ORIGIN}/${encodedBase}`);
    if (url.origin !== REPO_ORIGIN) return undefined;

    // A file name can hold a bare `%`, which is not an escape. It stays a `%`.
    const escapedPathname = url.pathname.slice(1).replace(/%(?![0-9a-f]{2})/gi, "%25");
    return decodeURIComponent(escapedPathname);
  } catch {
    return undefined;
  }
}

const IMAGE_RE =
  /!\[[^\]]*\]\(\s*<?([^)\s>]+)|<img\b[^>]*?\bsrc\s*=\s*["']?([^"'\s>]+)|^ {0,3}\[[^\]]+\]:\s*<?([^\s>]+)/gim;

const FENCE_RE = /^[\s>*+\-\d.)]*(?:`{3,}|~{3,})[ \t]*([\w#+.-]+)/gm;

/**
 * The addresses a Markdown file can show as images: `![alt](address)`, `<img src>`, and each link
 * definition, which an image can name. A match that is no image costs one failed read.
 */
export function imageTargets(source: string): string[] {
  const targets = new Set<string>();
  for (const match of source.matchAll(IMAGE_RE)) {
    const target = match[1] ?? match[2] ?? match[3];
    if (target !== undefined) targets.add(target);
  }
  return [...targets];
}

/**
 * The names on the code fences of a Markdown file, and `yaml` for its front matter. A line that
 * only looks like a fence can add a name. An export then keeps one more highlighter than it needs.
 */
export function fenceInfos(source: string): string[] {
  const infos = new Set<string>();
  if (source.startsWith("---")) infos.add("yaml");

  for (const match of source.matchAll(FENCE_RE)) {
    const info = match[1];
    if (info !== undefined) infos.add(info);
  }
  return [...infos];
}
