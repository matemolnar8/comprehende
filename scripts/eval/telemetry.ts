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
  const base = name.toLowerCase().replace(/[_-].*$/, "");
  return base === "shell" || base === "bash" || base === "exec";
}

/**
 * Classifies one raw shell command string (before any truncation) into the
 * distinct Comprehende workflow categories it invokes, or `["other"]` when none match.
 * Strips heredoc bodies first so JSON written to review.json never triggers false hits.
 */
export function classifyShellCommand(rawCommand: string): ShellCommandKind[] {
  const matched = new Set<ShellCommandKind>();
  const stripped = stripHeredocs(rawCommand).replace(/\\\r?\n/g, " ");
  for (const segment of splitShellSegments(stripped)) {
    for (const kind of classifySegment(segment)) {
      matched.add(kind);
    }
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

/** Removes POSIX heredoc and PowerShell here-string bodies when a matching closer exists. */
function stripHeredocs(script: string): string {
  const lines = script.split(/\r?\n/);
  const out: string[] = [];
  for (let i = 0; i < lines.length; i += 1) {
    const line = lines[i] ?? "";
    out.push(line);

    const posix = HEREDOC_OPENER.exec(line);
    if (posix !== null) {
      const stripTabs = posix[1] === "-";
      const delimiter = posix[2] ?? posix[3] ?? posix[4];
      if (delimiter !== undefined) {
        const closeIndex = findCloser(
          lines,
          i + 1,
          (candidate) => (stripTabs ? candidate.replace(/^\t+/, "") : candidate) === delimiter,
        );
        if (closeIndex !== -1) {
          i = closeIndex;
          continue;
        }
      }
    }

    const psQuote = /@(['"])\s*$/.exec(line)?.[1];
    if (psQuote !== undefined) {
      const closer = `${psQuote}@`;
      const closeIndex = findCloser(lines, i + 1, (candidate) => candidate === closer);
      if (closeIndex !== -1) {
        i = closeIndex;
      }
    }
  }
  return out.join("\n");
}

function findCloser(
  lines: readonly string[],
  start: number,
  matches: (line: string) => boolean,
): number {
  for (let i = start; i < lines.length; i += 1) {
    if (matches(lines[i] ?? "")) {
      return i;
    }
  }
  return -1;
}

/** Splits a shell script into command segments on unquoted separators, skipping `#` comments. */
function splitShellSegments(script: string): string[] {
  const segments: string[] = [];
  let current = "";
  let quote: "'" | '"' | undefined;

  const flush = (): void => {
    const trimmed = current.trim();
    if (trimmed !== "") {
      segments.push(trimmed);
    }
    current = "";
  };

  for (let i = 0; i < script.length; i += 1) {
    const ch = script[i] ?? "";
    const next = script[i + 1] ?? "";
    const prev = i > 0 ? (script[i - 1] ?? "") : "";

    if (quote === "'") {
      current += ch;
      if (ch === "'") {
        quote = undefined;
      }
      continue;
    }
    if (quote === '"') {
      current += ch;
      if (ch === "\\" && next !== "") {
        current += next;
        i += 1;
      } else if (ch === '"') {
        quote = undefined;
      }
      continue;
    }

    if (ch === "\\" && next !== "") {
      current += ch + next;
      i += 1;
      continue;
    }
    if (ch === "'" || ch === '"') {
      quote = ch;
      current += ch;
      continue;
    }
    if (ch === "#" && (current.trim() === "" || /\s/.test(prev))) {
      flush();
      while (i < script.length && script[i] !== "\n") {
        i += 1;
      }
      continue;
    }
    if (ch === "\n" || ch === "\r" || ch === ";" || ch === "{" || ch === "}") {
      flush();
      continue;
    }
    if (ch === "|") {
      flush();
      if (next === "|") {
        i += 1;
      }
      continue;
    }
    if (ch === "&" && prev !== ">" && prev !== "<") {
      if (next === "&") {
        flush();
        i += 1;
        continue;
      }
      // Keep a leading PowerShell `& <cmd>` intact; treat trailing/infix `&` as a separator.
      if (current.trim() !== "") {
        flush();
        continue;
      }
    }
    current += ch;
  }
  flush();
  return segments;
}

const SHELL_PREFIX_KEYWORDS = new Set([
  "if",
  "then",
  "elif",
  "else",
  "do",
  "!",
  "command",
  "time",
  "&",
]);

const GIT_VALUE_FLAGS = new Set([
  "-C",
  "-c",
  "--git-dir",
  "--work-tree",
  "--namespace",
  "--exec-path",
  "--super-prefix",
  "--config-env",
]);

const NPX_VALUE_FLAGS = new Set(["-p", "--package", "-c", "--call"]);

const CLI_SCRIPT_RE = /(?:^|[/\\])(?:comprehende(?:\.[cm]?[jt]s)?|cli[/\\]main\.[cm]?[jt]s)$/;

function classifySegment(segment: string): ShellCommandKind[] {
  const cleaned = segment.replace(/^(?:\(\s*)+/, "");
  const tokens = tokenizeShellWords(cleaned);
  let i = 0;
  while (i < tokens.length) {
    const token = tokens[i] ?? "";
    if (SHELL_PREFIX_KEYWORDS.has(token) || /^[A-Za-z_][A-Za-z0-9_]*=/.test(token)) {
      i += 1;
      continue;
    }
    break;
  }
  const cmd = tokens[i];
  if (cmd === undefined) {
    return [];
  }
  const base = commandBaseName(cmd);

  if (base === "git") {
    return isGitGrep(tokens, i + 1) ? ["grep"] : [];
  }

  const subIndex = comprehendeSubcommandIndex(tokens, i, base);
  if (subIndex === undefined) {
    return [];
  }
  const sub = tokens[subIndex];
  const rest = tokens.slice(subIndex + 1);
  if (sub === "pregroup") {
    return ["pregroup"];
  }
  if (sub === "validate") {
    return ["validate"];
  }
  if (sub === "show") {
    const kinds: ShellCommandKind[] = [];
    if (rest.some((arg) => arg === "--batch" || arg.startsWith("--batch="))) {
      kinds.push("showBatch");
    }
    if (
      rest.some(
        (arg) =>
          arg === "--file" ||
          arg.startsWith("--file=") ||
          arg === "--hunk" ||
          arg.startsWith("--hunk="),
      )
    ) {
      kinds.push("showTarget");
    }
    return kinds;
  }
  return [];
}

function isGitGrep(tokens: readonly string[], start: number): boolean {
  for (let i = start; i < tokens.length; i += 1) {
    const token = tokens[i] ?? "";
    if (GIT_VALUE_FLAGS.has(token)) {
      i += 1;
      continue;
    }
    if (token.startsWith("-")) {
      continue;
    }
    return token === "grep";
  }
  return false;
}

function comprehendeSubcommandIndex(
  tokens: readonly string[],
  start: number,
  base: string,
): number | undefined {
  if (base === "comprehende") {
    return start + 1;
  }
  if (base === "npx" || base === "pnpx") {
    let i = start + 1;
    while (i < tokens.length) {
      const token = tokens[i] ?? "";
      if (NPX_VALUE_FLAGS.has(token)) {
        i += 2;
        continue;
      }
      if (token.startsWith("-")) {
        i += 1;
        continue;
      }
      return /^comprehende(?:@.+)?$/.test(token) ? i + 1 : undefined;
    }
    return undefined;
  }
  if (base === "pnpm") {
    let i = start + 1;
    if (tokens[i] === "exec" || tokens[i] === "dlx") {
      i += 1;
    }
    const pkg = tokens[i];
    return pkg !== undefined && /^comprehende(?:@.+)?$/.test(pkg) ? i + 1 : undefined;
  }
  if (base === "node" || base === "vpx") {
    let i = start + 1;
    while (i < tokens.length && (tokens[i] ?? "").startsWith("-")) {
      i += 1;
    }
    const script = tokens[i];
    return script !== undefined && CLI_SCRIPT_RE.test(script) ? i + 1 : undefined;
  }
  return undefined;
}

function commandBaseName(token: string): string {
  const normalized = token.replace(/\\/g, "/");
  const slash = normalized.lastIndexOf("/");
  return (slash === -1 ? normalized : normalized.slice(slash + 1))
    .toLowerCase()
    .replace(/\.(?:cmd|exe|bat)$/, "");
}

function tokenizeShellWords(segment: string): string[] {
  const words: string[] = [];
  let current = "";
  let inWord = false;
  let quote: "'" | '"' | undefined;

  for (let i = 0; i < segment.length; i += 1) {
    const ch = segment[i] ?? "";
    const next = segment[i + 1] ?? "";

    if (quote === "'") {
      if (ch === "'") {
        quote = undefined;
      } else {
        current += ch;
      }
      continue;
    }
    if (quote === '"') {
      if (ch === "\\" && next !== "") {
        current += next;
        i += 1;
      } else if (ch === '"') {
        quote = undefined;
      } else {
        current += ch;
      }
      continue;
    }

    if (/\s/.test(ch)) {
      if (inWord) {
        words.push(current);
        current = "";
        inWord = false;
      }
      continue;
    }
    inWord = true;
    if (ch === "'" || ch === '"') {
      quote = ch;
      continue;
    }
    if (ch === "\\" && next !== "") {
      current += next;
      i += 1;
      continue;
    }
    current += ch;
  }
  if (inWord) {
    words.push(current);
  }
  return words;
}
