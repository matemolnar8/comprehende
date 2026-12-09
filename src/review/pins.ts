import { showFile } from "../git/show.ts";
import { isLinePinned, textLineCount } from "../schema/source.ts";
import type { ReviewDocument, SourceSide } from "../schema/types.ts";

export type StaleCommentPin = {
  id: string;
  path: string;
  side: SourceSide;
  line: number;
};

export async function staleCommentPins(
  cwd: string,
  document: ReviewDocument,
  range: { baseSha: string; headSha: string },
): Promise<StaleCommentPin[]> {
  const pinned = (document.sources ?? []).filter(isLinePinned);
  const lineCounts = new Map<string, Promise<number | undefined>>();
  const lineCountFor = (sha: string, path: string): Promise<number | undefined> => {
    const key = `${sha}\0${path}`;
    const existing = lineCounts.get(key);
    if (existing !== undefined) {
      return existing;
    }
    const read = showFile(cwd, sha, path).then(
      (content) => textLineCount(content),
      () => undefined,
    );
    lineCounts.set(key, read);
    return read;
  };
  const matches = await Promise.all(
    pinned.map(async (source) => {
      const sha = source.side === "old" ? range.baseSha : range.headSha;
      const count = await lineCountFor(sha, source.path);
      return count !== undefined && source.line >= 1 && source.line <= count;
    }),
  );
  return pinned
    .filter((_, index) => !matches[index])
    .map((source) => ({ id: source.id, path: source.path, side: source.side, line: source.line }));
}

export function commentPinErrors(pins: readonly StaleCommentPin[]): string[] {
  if (pins.length === 0) {
    return [];
  }
  const lines = pins.map((pin) => `  ${pin.id} ${pin.path} ${pin.side}:${pin.line}`);
  return [`stale: ${pins.length} comment pin(s) do not match live git:\n${lines.join("\n")}`];
}
