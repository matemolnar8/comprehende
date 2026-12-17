import { basename as nodeBasename, dirname, isAbsolute, resolve, sep } from "node:path";
import { assertSafePath, isSafePath } from "../api/paths.ts";
import { basename as posixBasename } from "../schema/types.ts";
import { git, gitOk } from "./exec.ts";

export { assertSafePath, isSafePath };

export type PinnedRange = {
  baseRef: string;
  headRef: string;
  baseSha: string;
  headSha: string;
  mergeBaseSha: string;
};

export type RepoIdentity = {
  name: string;
  origin: string | null;
  /** Absolute path of the work tree. */
  root: string;
};

export const rangeLabel = (baseRef: string, headRef: string) => `${baseRef}...${headRef}`;

export function assertSafeRef(ref: string): void {
  if (ref.trim() === "") throw new Error("git ref must be a non-empty string");
  if (ref.startsWith("-") || ref.includes("\0")) throw new Error(`invalid git ref: ${ref}`);
}

export async function assertWorkTree(cwd: string): Promise<void> {
  const result = await git(cwd, ["rev-parse", "--is-inside-work-tree"], { allowFail: true });
  if (result.trim() !== "true") {
    throw new Error(
      "cwd is not a git work tree. Run comprehende inside the repository under review.",
    );
  }
}

async function resolveVerifiedCommit(cwd: string, ref: string): Promise<string> {
  const stdout = await git(cwd, ["rev-parse", "--verify", "--end-of-options", `${ref}^{commit}`]);
  return stdout.trim();
}

export async function resolveCommit(cwd: string, ref: string): Promise<string> {
  assertSafeRef(ref);
  return resolveVerifiedCommit(cwd, ref);
}

/** Validate both refs before spawning git so one unsafe ref rejects with zero git calls. */
export async function resolveCommitPair(
  cwd: string,
  baseRef: string,
  headRef: string,
): Promise<[string, string]> {
  assertSafeRef(baseRef);
  assertSafeRef(headRef);
  return Promise.all([resolveVerifiedCommit(cwd, baseRef), resolveVerifiedCommit(cwd, headRef)]);
}

export async function mergeBase(cwd: string, baseRef: string, headRef: string): Promise<string> {
  const stdout = await git(cwd, ["merge-base", baseRef, headRef]);
  return stdout.trim();
}

/** Resolve refs to commits once. Later checkout or branch motion does not move these SHAs. */
export async function pinRange(
  cwd: string,
  baseRef: string,
  headRef: string,
): Promise<PinnedRange> {
  const [baseSha, headSha] = await resolveCommitPair(cwd, baseRef, headRef);
  const mergeBaseSha = await mergeBase(cwd, baseSha, headSha);
  return { baseRef, headRef, baseSha, headSha, mergeBaseSha };
}

export async function gitCommonDir(cwd: string): Promise<string> {
  const raw = (await git(cwd, ["rev-parse", "--path-format=absolute", "--git-common-dir"])).trim();
  return isAbsolute(raw) ? raw : resolve(cwd, raw);
}

/** Last path segment of a git remote URL, without .git. */
export function nameFromRemoteUrl(url: string): string | null {
  const trimmed = url
    .trim()
    .replace(/\.git$/i, "")
    .replace(/\/+$/, "");
  if (!trimmed) return null;

  let repoPath = trimmed;
  if (trimmed.includes("://")) {
    repoPath = trimmed.replace(/^[^:]+:\/\/[^/]+\//, "");
  } else if (trimmed.includes(":")) {
    repoPath = trimmed.slice(trimmed.lastIndexOf(":") + 1);
  }

  return posixBasename(repoPath) || null;
}

/** Drop userinfo from an http(s) remote so a copied prompt never carries a token. */
export function stripRemoteCredentials(url: string): string {
  const trimmed = url.trim();
  if (!/^[a-zA-Z][a-zA-Z0-9+.-]*:\/\//.test(trimmed)) return trimmed;

  try {
    const parsed = new URL(trimmed);
    if (!parsed.username && !parsed.password) return trimmed;
    parsed.username = "";
    parsed.password = "";
    return parsed.toString().replace(/\/$/, "");
  } catch {
    return trimmed;
  }
}

export async function readRepoIdentity(cwd: string): Promise<RepoIdentity> {
  const [originText, rootText] = await Promise.all([
    git(cwd, ["config", "--get", "remote.origin.url"], { allowFail: true }),
    git(cwd, ["rev-parse", "--show-toplevel"]),
  ]);
  const origin = originText.trim() ? stripRemoteCredentials(originText) : null;
  const remoteName = origin ? nameFromRemoteUrl(origin) : null;
  const name = remoteName ?? nodeBasename(dirname(await gitCommonDir(cwd)));
  return { name, origin, root: rootText.trim() };
}

const DEFAULT_BASE_CANDIDATES = [
  "main",
  "master",
  "trunk",
  "origin/main",
  "origin/master",
  "origin/trunk",
] as const;

export async function defaultBaseRef(cwd: string): Promise<string> {
  const remoteHead = (
    await git(cwd, ["symbolic-ref", "--quiet", "refs/remotes/origin/HEAD"], { allowFail: true })
  ).trim();
  if (remoteHead.startsWith("refs/remotes/")) {
    return remoteHead.slice("refs/remotes/".length);
  }

  for (const candidate of DEFAULT_BASE_CANDIDATES) {
    if (await gitOk(cwd, ["rev-parse", "--verify", "--end-of-options", `${candidate}^{commit}`])) {
      return candidate;
    }
  }

  throw new Error("could not detect a default base branch; pass --base <ref>");
}

export function resolveInsideRoot(root: string, relativePath: string): string {
  assertSafePath(relativePath);
  const resolvedRoot = resolve(root);
  const resolvedTarget = resolve(root, relativePath);
  const prefix = resolvedRoot.endsWith(sep) ? resolvedRoot : `${resolvedRoot}${sep}`;
  if (resolvedTarget !== resolvedRoot && !resolvedTarget.startsWith(prefix)) {
    throw new Error(`invalid path: ${relativePath}`);
  }
  return resolvedTarget;
}
