export const SHELL_COMMAND_KINDS = [
  "pregroup",
  "showBatch",
  "showTarget",
  "grep",
  "validate",
  "other",
] as const;

export type ShellCommandKind = (typeof SHELL_COMMAND_KINDS)[number];

export type CommandCounts = Record<ShellCommandKind, number>;

export const VALIDATE_ERROR_MAX = 400;
export const MAX_VALIDATE_ERRORS = 5;

const FIRST_LINE_MAX = 120;

export function emptyCommandCounts(): CommandCounts {
  return {
    pregroup: 0,
    showBatch: 0,
    showTarget: 0,
    grep: 0,
    validate: 0,
    other: 0,
  };
}

/** True for shell execution tool names across Muse, Claude Code, and Cursor. */
export function isShellTool(name: string): boolean {
  const lower = name.toLowerCase();
  return lower === "bash" || lower === "shell";
}

/**
 * Classifies one raw shell command string (before any truncation) into the
 * distinct Comprehende workflow categories it invokes, or `["other"]` when none match.
 * Strips POSIX heredoc bodies first so JSON written to review.json never triggers false hits.
 */
export function classifyShellCommand(rawCommand: string): ShellCommandKind[] {
  const matched = new Set<ShellCommandKind>();
  const stripped = stripHeredocs(rawCommand).replace(/\\\r?\n/g, " ");
  for (const segment of stripped.split(/(?:&&|\|\||[;|\n])/)) {
    classifySegment(segment, matched);
  }
  if (matched.size === 0) {
    return ["other"];
  }
  return SHELL_COMMAND_KINDS.filter((kind) => matched.has(kind));
}

/** Classifies a raw shell command, increments `counts`, and returns the matched kinds. */
export function recordShellCommand(counts: CommandCounts, rawCommand: string): ShellCommandKind[] {
  const kinds = classifyShellCommand(rawCommand);
  for (const kind of kinds) {
    counts[kind] += 1;
  }
  return kinds;
}

/** Sums command counts across cases. Undefined when no case recorded counts (legacy runs). */
export function sumCommandCounts(
  items: readonly (CommandCounts | undefined)[],
): CommandCounts | undefined {
  let seen = false;
  const total = emptyCommandCounts();
  for (const counts of items) {
    if (counts === undefined) {
      continue;
    }
    seen = true;
    for (const kind of SHELL_COMMAND_KINDS) {
      total[kind] += counts[kind];
    }
  }
  return seen ? total : undefined;
}

/** Normalizes and caps a failed `validate` tool result so result.json stays lean. */
export function clipValidateError(raw: string | undefined): string | undefined {
  if (raw === undefined) {
    return undefined;
  }
  const normalized = raw.replace(/\r\n/g, "\n").trim();
  if (normalized === "") {
    return undefined;
  }
  return normalized.length > VALIDATE_ERROR_MAX
    ? `${normalized.slice(0, VALIDATE_ERROR_MAX - 3)}...`
    : normalized;
}

export function pushValidateError(errors: string[], raw: string | undefined): void {
  if (errors.length >= MAX_VALIDATE_ERRORS) {
    return;
  }
  const clipped = clipValidateError(raw);
  if (clipped !== undefined) {
    errors.push(clipped);
  }
}

/** Concise one-line preview of a validate failure, skipping a bare `Exit code N` header line. */
export function firstValidateErrorLine(error: string): string {
  const lines = error
    .split("\n")
    .map((line) => line.trim())
    .filter((line) => line !== "");
  const informative = lines.find((line) => !/^exit code \d+$/i.test(line)) ?? lines[0] ?? "";
  return informative.length > FIRST_LINE_MAX
    ? `${informative.slice(0, FIRST_LINE_MAX)}...`
    : informative;
}

/** Concise per-case or run-total command count tokens for summary lines. */
export function formatCommandCounts(counts: CommandCounts): string[] {
  return [
    `pregroup ${counts.pregroup}`,
    `show ${counts.showBatch}`,
    ...(counts.showTarget > 0 ? [`show-target ${counts.showTarget}`] : []),
    `grep ${counts.grep}`,
    `val ${counts.validate}`,
    ...(counts.other > 0 ? [`other ${counts.other}`] : []),
  ];
}

const HEREDOC_OPENER =
  /(?:^|[^<])<<(-?)(?!<)\s*(?:'([^']+)'|"([^"]+)"|\\?([A-Za-z_][A-Za-z0-9_-]*))/;

/** Removes POSIX heredoc bodies when a matching closing delimiter exists. */
function stripHeredocs(script: string): string {
  const lines = script.split(/\r?\n/);
  const kept: string[] = [];
  for (let i = 0; i < lines.length; i += 1) {
    const line = lines[i] ?? "";
    kept.push(line);
    const match = HEREDOC_OPENER.exec(line);
    if (match === null) {
      continue;
    }
    const stripTabs = match[1] === "-";
    const delimiter = match[2] ?? match[3] ?? match[4];
    if (delimiter === undefined || delimiter === "") {
      continue;
    }
    const closer = findHeredocCloser(lines, i + 1, delimiter, stripTabs);
    if (closer !== -1) {
      i = closer;
    }
  }
  return kept.join("\n");
}

function findHeredocCloser(
  lines: readonly string[],
  start: number,
  delimiter: string,
  stripTabs: boolean,
): number {
  for (let i = start; i < lines.length; i += 1) {
    const raw = lines[i] ?? "";
    const candidate = stripTabs ? raw.replace(/^\t+/, "") : raw;
    if (candidate === delimiter) {
      return i;
    }
  }
  return -1;
}

const CLI_SUBCOMMAND_RE =
  /(?:comprehende(?:@[^\s'"]+)?|cli\/main\.js)['"]?\s+(pregroup|validate|show)\b/g;
const GIT_GREP_RE = /(?:^|[\s({])git(?:\s+-\S+(?:\s+\S+)?)*\s+grep\b/;
const PRINT_CMD_RE = /^(?:[({]\s*)*(?:echo|printf)\b/;

function classifySegment(segment: string, matched: Set<ShellCommandKind>): void {
  const trimmed = segment.trim();
  if (trimmed === "" || trimmed.startsWith("#") || PRINT_CMD_RE.test(trimmed)) {
    return;
  }
  for (const match of trimmed.matchAll(CLI_SUBCOMMAND_RE)) {
    const subcommand = match[1];
    if (subcommand === "pregroup" || subcommand === "validate") {
      matched.add(subcommand);
    } else if (subcommand === "show") {
      const rest = trimmed.slice((match.index ?? 0) + match[0].length);
      if (/--batch\b/.test(rest)) {
        matched.add("showBatch");
      } else {
        matched.add("showTarget");
      }
    }
  }
  if (GIT_GREP_RE.test(trimmed)) {
    matched.add("grep");
  }
}
