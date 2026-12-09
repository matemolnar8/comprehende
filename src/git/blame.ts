import { assertSafePath, assertSafeRef } from "./repo.ts";
import { git } from "./exec.ts";

export type BlameLine = {
  sha: string;
  author: string;
  timestamp: number;
  /** First line of the commit message. */
  summary: string;
  line: number;
  text: string;
};

export async function blameFile(cwd: string, ref: string, path: string): Promise<BlameLine[]> {
  assertSafeRef(ref);
  assertSafePath(path);
  const stdout = await git(cwd, ["blame", "--porcelain", ref, "--", path]);
  return parseBlamePorcelain(stdout);
}

type CommitMeta = {
  author: string;
  timestamp: number;
  summary: string;
};

const BLAME_HEADER = /^([0-9a-f]{40}(?:[0-9a-f]{24})?) (\d+) (\d+)(?: (\d+))?$/;

export function parseBlamePorcelain(text: string): BlameLine[] {
  const lines: BlameLine[] = [];
  const commits = new Map<string, CommitMeta>();
  const raw = text.split("\n");
  let sha = "";
  let lineNo = 0;
  let meta: CommitMeta = { author: "", timestamp: 0, summary: "" };
  for (const line of raw) {
    if (line.startsWith("\t")) {
      lines.push({
        sha,
        author: meta.author,
        timestamp: meta.timestamp,
        summary: meta.summary,
        line: lineNo,
        text: line.slice(1),
      });
      continue;
    }
    const header = BLAME_HEADER.exec(line);
    if (header && header[1] !== undefined && header[3] !== undefined) {
      sha = header[1];
      lineNo = Number(header[3]);
      let existing = commits.get(sha);
      if (existing === undefined) {
        existing = { author: "", timestamp: 0, summary: "" };
        commits.set(sha, existing);
      }
      meta = existing;
      continue;
    }
    if (line.startsWith("author ")) {
      meta.author = line.slice("author ".length);
      continue;
    }
    if (line.startsWith("author-time ")) {
      meta.timestamp = Number(line.slice("author-time ".length));
      continue;
    }
    if (line.startsWith("summary ")) {
      meta.summary = line.slice("summary ".length);
    }
  }
  return lines;
}
