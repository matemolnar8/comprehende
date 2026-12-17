import { git } from "./exec.ts";
import { assertSafePath, assertSafeRef } from "./repo.ts";

export type CommitInfo = {
  sha: string;
  shortSha: string;
  subject: string;
  body: string;
  author: string;
  date: string;
};

export type BlameLine = {
  sha: string;
  author: string;
  timestamp: number;
  /** First line of the commit message. */
  summary: string;
  line: number;
  text: string;
};

export async function listCommits(
  cwd: string,
  baseRef: string,
  headRef: string,
): Promise<CommitInfo[]> {
  const output = await git(cwd, [
    "log",
    "--format=%H%x00%h%x00%s%x00%an%x00%ad%x00%b%x1e",
    "--date=short",
    "--end-of-options",
    `${baseRef}...${headRef}`,
  ]);

  return output
    .split("\x1e")
    .map((record) => record.replace(/^\n/, ""))
    .filter(Boolean)
    .map((record) => {
      const [sha = "", shortSha = "", subject = "", author = "", date = "", ...bodyParts] =
        record.split("\0");
      return {
        sha,
        shortSha,
        subject,
        author,
        date,
        body: bodyParts.join("\0").replace(/\n+$/u, ""),
      };
    });
}

/** Subjects of commits reachable from `headRef` but not from `previousHead` or `baseRef`. A rebased commit with the same patch does not count. */
export async function listNewSubjects(
  cwd: string,
  previousHead: string,
  baseRef: string,
  headRef: string,
): Promise<string[]> {
  const output = await git(cwd, [
    "log",
    "--format=%s",
    "--right-only",
    "--cherry-pick",
    "--end-of-options",
    `${previousHead}...${headRef}`,
    `^${baseRef}`,
  ]);
  return output.split("\n").filter(Boolean);
}

const BLAME_HEADER = /^([0-9a-f]{40}(?:[0-9a-f]{24})?) (\d+) (\d+)(?: (\d+))?$/;

export async function blameFile(cwd: string, ref: string, path: string): Promise<BlameLine[]> {
  assertSafeRef(ref);
  assertSafePath(path);
  const output = await git(cwd, ["blame", "--porcelain", ref, "--", path]);
  return parseBlamePorcelain(output);
}

export function parseBlamePorcelain(text: string): BlameLine[] {
  const lines: BlameLine[] = [];
  const commits = new Map<string, { author: string; timestamp: number; summary: string }>();

  let sha = "";
  let lineNo = 0;
  let meta = { author: "", timestamp: 0, summary: "" };

  for (const line of text.split("\n")) {
    if (line.startsWith("\t")) {
      lines.push({ sha, ...meta, line: lineNo, text: line.slice(1) });
      continue;
    }

    const headerMatch = BLAME_HEADER.exec(line);
    if (headerMatch?.[1] && headerMatch[3]) {
      sha = headerMatch[1];
      lineNo = Number(headerMatch[3]);
      meta = commits.get(sha) ?? { author: "", timestamp: 0, summary: "" };
      commits.set(sha, meta);
    } else if (line.startsWith("author ")) {
      meta.author = line.slice(7);
    } else if (line.startsWith("author-time ")) {
      meta.timestamp = Number(line.slice(12));
    } else if (line.startsWith("summary ")) {
      meta.summary = line.slice(8);
    }
  }

  return lines;
}
