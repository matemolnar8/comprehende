import { git, gitBufferWithInput, GitError } from "./exec.ts";
import { assertSafePath, assertSafeRef } from "./repo.ts";

/** Generators put their marker at the top; a license header can push it down a few lines. */
const HEADER_LINES = 20;

/** Loose so git narrows cheaply in POSIX regex; `hasGeneratedMarker` decides. */
const GIT_PATTERN = "generated|do not (edit|modify)";

const MARKER =
  /@generated|do not (edit|modify)|auto[- ]?generated|automatically generated|file (is|was) generated|^\W*(code )?generated (by|file)\b/i;

/** A line that states the file is generated, as codegen tools write it. A mention in prose is not one. */
export function hasGeneratedMarker(line: string): boolean {
  return MARKER.test(line);
}

/** Paths whose blob at `ref` carries a generated marker in its first lines or `linguist-generated` in `.gitattributes`. */
export async function generatedPaths(
  cwd: string,
  ref: string,
  paths: readonly string[],
): Promise<Set<string>> {
  assertSafeRef(ref);
  for (const path of paths) {
    assertSafePath(path);
  }
  if (paths.length === 0) {
    return new Set();
  }
  const [fromHeader, fromAttrs] = await Promise.all([
    grepGeneratedPaths(cwd, ref, paths),
    checkAttrGeneratedPaths(cwd, ref, paths),
  ]);
  const generated = new Set(fromHeader);
  for (const path of fromAttrs.set) {
    generated.add(path);
  }
  for (const path of fromAttrs.unset) {
    generated.delete(path);
  }
  return generated;
}

async function grepGeneratedPaths(
  cwd: string,
  ref: string,
  paths: readonly string[],
): Promise<Set<string>> {
  const generated = new Set<string>();
  const stdout = await git(
    cwd,
    [
      "--literal-pathspecs",
      "grep",
      "-z",
      "-n",
      "-i",
      "-I",
      "-E",
      "-e",
      GIT_PATTERN,
      ref,
      "--",
      ...paths,
    ],
    { allowFail: true },
  );
  for (const record of stdout.split("\n")) {
    const [refPath, line, text] = record.split("\0");
    if (refPath === undefined || line === undefined || text === undefined) {
      continue;
    }
    if (Number(line) <= HEADER_LINES && hasGeneratedMarker(text)) {
      generated.add(refPath.slice(ref.length + 1));
    }
  }
  return generated;
}

type AttrResult = { set: Set<string>; unset: Set<string> };

/**
 * Read `linguist-generated` attributes at `ref` in one batched `git check-attr` call.
 * Git <2.40 lacks `--source`; fall back cleanly to no attribute matches.
 */
async function checkAttrGeneratedPaths(
  cwd: string,
  ref: string,
  paths: readonly string[],
): Promise<AttrResult> {
  const set = new Set<string>();
  const unset = new Set<string>();
  let stdout: Buffer;
  try {
    stdout = await gitBufferWithInput(
      cwd,
      ["check-attr", `--source=${ref}`, "--stdin", "-z", "linguist-generated"],
      Buffer.from(`${paths.join("\0")}\0`, "utf8"),
    );
  } catch (error) {
    if (isUnsupportedCheckAttrSource(error)) {
      return { set, unset };
    }
    throw error;
  }
  const fields = stdout.toString("utf8").split("\0");
  for (let i = 0; i + 2 < fields.length; i += 3) {
    const path = fields[i];
    const attr = fields[i + 1];
    const value = fields[i + 2];
    if (path === undefined || attr !== "linguist-generated" || value === undefined) {
      continue;
    }
    const normalized = value.toLowerCase();
    if (normalized === "set" || normalized === "true") {
      set.add(path);
    } else if (normalized === "unset" || normalized === "false") {
      unset.add(path);
    }
  }
  return { set, unset };
}

function isUnsupportedCheckAttrSource(error: unknown): boolean {
  if (!(error instanceof GitError)) {
    return false;
  }
  return /(?:unknown|unrecognized) option.*source/i.test(error.stderr);
}
