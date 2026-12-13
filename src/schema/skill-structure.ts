import { parseArgv } from "../cli/args.ts";
import { listedCliPins, SKILL_UPDATE_HINT } from "./cli-pin.ts";
import { FOCUS_MAX_LINES, NOTES_MAX, QUESTIONS_MAX } from "./types.ts";

/**
 * Numbers the skill states that the schema enforces. Each phrase must match
 * SKILL.md, and its captured number must equal the constant.
 */
const SCHEMA_LIMITS = [
  {
    name: "QUESTIONS_MAX",
    value: QUESTIONS_MAX,
    phrases: [/`questions` \(array of at most (\w+) strings\)/, /holds at most (\w+) questions?/],
  },
  { name: "NOTES_MAX", value: NOTES_MAX, phrases: [/At most (\w+) per group/] },
  {
    name: "FOCUS_MAX_LINES",
    value: FOCUS_MAX_LINES,
    phrases: [/hunk longer than (\w+) lines/, /at most (\w+) lines inside one live hunk/],
  },
] as const;

const NUMBER_WORDS = ["zero", "one", "two", "three", "four", "five", "six", "seven", "eight"];

const STEP_REF =
  /\b(?:(Workflow|Refresh) )?[Ss]teps?[ -](\d+(?:(?:, |,? and |,? or )\d+)*)(?: of the (Workflow|Refresh))?/g;
const REFERENCE_LINK = /references\/([\w.-]+\.md)/g;
const FLAG = String.raw` +--[\w-]+(?: +(?:"[^"]*"|<[^>]+>|[^\s\`"-][^\s\`]*))?`;
const CLI_CALL = new RegExp(
  String.raw`(?:npx comprehende@[^\s\`]+|<cli>) +([a-z][\w-]*)((?:${FLAG})*)`,
  "g",
);
/** A code span that opens with a command and flags, such as `show --hunk "<ref>"`. */
const SHORT_CLI_CALL = new RegExp(String.raw`\`([a-z][\w-]*)((?:${FLAG})+)`, "g");

/** Repo-specific internals that must never leak into the portable skill prose. */
const REPO_LEAK_PATTERN =
  /\b(?:skills-next|Taste Lab|BUGBOT|PierreDiff|eval\/cases|src\/(?:cli|git|review|schema))\b/;

/** Partial denylist of ecosystem lockfile filenames: the skill derives mechanical files from the diff, never a static list. */
const ECOSYSTEM_LOCKFILE_PATTERN =
  /\b(?:package-lock\.json|pnpm-lock\.yaml|yarn\.lock|bun\.lockb?|Cargo\.lock|poetry\.lock|uv\.lock|Pipfile\.lock|Gemfile\.lock|composer\.lock|go\.sum|flake\.lock)\b/;

/**
 * Checks that the skill's cross-references hold: step references, reachable
 * reference files, CLI commands and flags, reference-file pins, numbers
 * that mirror schema limits, and portability (no repo internals or lockfile lists).
 * `files` maps paths relative to the skill root to their text.
 */
export function skillStructureErrors(files: ReadonlyMap<string, string>): string[] {
  const skillMd = files.get("SKILL.md") ?? "";
  const markdown = [...files].filter(([path]) => path.endsWith(".md"));
  const workflow = numberedSteps(section(skillMd, "Workflow"));
  const refresh = numberedSteps(files.get("references/refresh.md") ?? "");
  const errors: string[] = [];

  for (const [path, text] of markdown) {
    const own = path === "SKILL.md" ? workflow : numberedSteps(text);
    const numbers = own.map(([n]) => n);
    if (numbers.some((n, i) => n !== i + 1)) {
      errors.push(`${path}: steps are numbered ${numbers.join(", ")}, not 1 to ${numbers.length}`);
    }
    for (const match of text.matchAll(STEP_REF)) {
      const scope = match[1] ?? match[3];
      const steps = scope === "Workflow" ? workflow : scope === "Refresh" ? refresh : own;
      const label = scope === "Refresh" ? "Refresh" : scope === undefined ? path : "the Workflow";
      for (const n of (match[2] ?? "").split(/\D+/).map(Number)) {
        if (!steps.some(([step]) => step === n)) {
          errors.push(`${path}: "${match[0]}" names step ${n}, but ${label} has no step ${n}`);
        }
      }
    }
    for (const [, command = "", flags = ""] of text.matchAll(CLI_CALL)) {
      errors.push(...cliCallErrors(path, command, flags));
    }
    for (const [, command = "", flags = ""] of text.matchAll(SHORT_CLI_CALL)) {
      if (isCommand(command)) {
        errors.push(...cliCallErrors(path, command, flags));
      }
    }
    if (path !== "SKILL.md" && listedCliPins(text).length > 0) {
      errors.push(
        `${path} pins npx comprehende@<version>; write <cli>, because sync re-pins SKILL.md only`,
      );
    }
    const leak = REPO_LEAK_PATTERN.exec(text);
    if (leak !== null) {
      errors.push(
        `${path}: names this repo's internals ("${leak[0]}"); skill rules must fit any repo`,
      );
    }
    const lockfile = ECOSYSTEM_LOCKFILE_PATTERN.exec(text);
    if (lockfile !== null) {
      errors.push(
        `${path}: lists ecosystem lockfile "${lockfile[0]}"; take lockfiles from the diff instead`,
      );
    }
  }

  errors.push(
    ...stepBlockErrors(workflow, "Workflow", files),
    ...stepBlockErrors(refresh, "Refresh", files),
  );
  errors.push(...reachabilityErrors(files));
  errors.push(...limitErrors(skillMd));
  if (!skillMd.includes(SKILL_UPDATE_HINT)) {
    errors.push(
      "SKILL.md update hint changed; adjust SKILL_UPDATE_HINT and scripts/install-local-skill.ts",
    );
  }
  return errors;
}

type Steps = ReadonlyArray<readonly [number, string]>;

/** Top-level `N. ` list items in order, each with its N and the text up to the next item. */
function numberedSteps(markdown: string): Steps {
  return markdown
    .split(/^(?=\d+\. )/m)
    .slice(1)
    .map((part) => [Number.parseInt(part, 10), part] as const);
}

/** The text under `## <title>`, up to the next `## ` heading. */
function section(markdown: string, title: string): string {
  const start = markdown.indexOf(`\n## ${title}\n`);
  if (start === -1) {
    return "";
  }
  const end = markdown.indexOf("\n## ", start + 1);
  return markdown.slice(start, end === -1 ? undefined : end);
}

function isCommand(command: string): boolean {
  const parsed = parseArgv([command]);
  return !(parsed.kind === "error" && parsed.message.startsWith("Unknown command"));
}

function cliCallErrors(path: string, command: string, flags: string): string[] {
  if (!isCommand(command)) {
    return [`${path}: \`${command}\` is not a comprehende command`];
  }
  return [...flags.matchAll(/--([\w-]+)/g)].flatMap(([flag]) => {
    const parsed = parseArgv([command, flag]);
    return parsed.kind === "error" && parsed.message.includes("does not take")
      ? [`${path}: ${parsed.message}`]
      : [];
  });
}

/** `powershell.md` replaces each `sh` block of a step, so its step headings and those blocks agree. */
function stepBlockErrors(
  steps: Steps,
  scope: "Workflow" | "Refresh",
  files: ReadonlyMap<string, string>,
): string[] {
  const powershell = files.get("references/powershell.md");
  if (powershell === undefined) {
    return [];
  }
  const withBlock = steps.filter(([, text]) => text.includes("```sh")).map(([n]) => n);
  const headings = [...powershell.matchAll(new RegExp(`^## ${scope} step (\\d+)$`, "gm"))].map(
    (match) => Number(match[1]),
  );
  if (withBlock.join() === headings.join()) {
    return [];
  }
  return [
    `references/powershell.md has "## ${scope} step" headings for ${headings.join(", ") || "none"}, but the ${scope} steps with a sh block are ${withBlock.join(", ") || "none"}`,
  ];
}

function reachabilityErrors(files: ReadonlyMap<string, string>): string[] {
  const errors: string[] = [];
  const reached = new Set(["SKILL.md"]);
  const queue = ["SKILL.md"];
  for (const from of queue) {
    for (const [, name] of (files.get(from) ?? "").matchAll(REFERENCE_LINK)) {
      const target = `references/${name}`;
      if (!files.has(target)) {
        errors.push(`${from} points to ${target}, which does not exist`);
      } else if (!reached.has(target)) {
        reached.add(target);
        queue.push(target);
      }
    }
  }
  for (const path of files.keys()) {
    if (path.startsWith("references/") && path.endsWith(".md") && !reached.has(path)) {
      errors.push(`${path} is not reachable from SKILL.md`);
    }
  }
  return errors;
}

function limitErrors(skillMd: string): string[] {
  return SCHEMA_LIMITS.flatMap(({ name, value, phrases }) =>
    phrases.flatMap((phrase) => {
      const word = phrase.exec(skillMd)?.[1];
      if (word === undefined) {
        return [`SKILL.md no longer matches ${phrase}; update SCHEMA_LIMITS for ${name}`];
      }
      const stated = NUMBER_WORDS.includes(word) ? NUMBER_WORDS.indexOf(word) : Number(word);
      return stated === value
        ? []
        : [`SKILL.md says "${word}" where the schema's ${name} is ${value}`];
    }),
  );
}
