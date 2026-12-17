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
const FLAG = String.raw` +--[\w-]+(?: +(?:"[^"]*"|<[^>]+>|[^\s\`"-][^\s\`]*))?`;
const CLI_CALL = new RegExp(
  String.raw`(?:npx comprehende@[^\s\`]+|<cli>) +([a-z][\w-]*)((?:${FLAG})*)`,
  "g",
);
/** A code span that opens with a command and flags, such as `show --hunk "<ref>"`. */
const SHORT_CALL = new RegExp(String.raw`\`([a-z][\w-]*)((?:${FLAG})+)`, "g");
/** Repo-specific internals that must never leak into the portable skill prose. */
const REPO_LEAK =
  /\b(?:skills-next|Taste Lab|BUGBOT|PierreDiff|eval\/cases|src\/(?:cli|git|review|schema))\b/;
/** Partial denylist of ecosystem lockfile filenames: the skill derives mechanical files from the diff, never a static list. */
const LOCKFILE_RE =
  /\b(?:package-lock\.json|pnpm-lock\.yaml|yarn\.lock|bun\.lockb?|Cargo\.lock|poetry\.lock|uv\.lock|Pipfile\.lock|Gemfile\.lock|composer\.lock|go\.sum|flake\.lock)\b/;

type NumberedStep = readonly [stepNumber: number, body: string];

/** Top-level `N. ` list items in order, each with its N and the text up to the next item. */
function numberedSteps(markdown: string): NumberedStep[] {
  return markdown
    .split(/^(?=\d+\. )/m)
    .slice(1)
    .map((block) => [Number.parseInt(block, 10), block] as const);
}

/** The text under `## <title>`, up to the next `## ` heading. */
function extractSection(markdown: string, title: string): string {
  const start = markdown.indexOf(`\n## ${title}\n`);
  if (start === -1) return "";
  const end = markdown.indexOf("\n## ", start + 1);
  return markdown.slice(start, end === -1 ? undefined : end);
}

function isKnownCommand(command: string): boolean {
  const parsed = parseArgv([command]);
  return !(parsed.kind === "error" && parsed.message.startsWith("Unknown command"));
}

function cliFlagErrors(path: string, command: string, flags: string): string[] {
  if (!isKnownCommand(command)) {
    return [`${path}: \`${command}\` is not a comprehende command`];
  }

  const errors: string[] = [];
  for (const [flag] of flags.matchAll(/--([\w-]+)/g)) {
    const parsed = parseArgv([command, flag]);
    if (parsed.kind === "error" && parsed.message.includes("does not take")) {
      errors.push(`${path}: ${parsed.message}`);
    }
  }
  return errors;
}

function resolveStepScope(
  scope: string | undefined,
  path: string,
  workflow: readonly NumberedStep[],
  refresh: readonly NumberedStep[],
  own: readonly NumberedStep[],
): { steps: readonly NumberedStep[]; label: string } {
  if (scope === "Workflow") return { steps: workflow, label: "the Workflow" };
  if (scope === "Refresh") return { steps: refresh, label: "Refresh" };
  return { steps: own, label: path };
}

function checkMarkdownFile(
  path: string,
  text: string,
  workflow: readonly NumberedStep[],
  refresh: readonly NumberedStep[],
  errors: string[],
): void {
  const ownSteps = path === "SKILL.md" ? workflow : numberedSteps(text);
  const stepNumbers = ownSteps.map(([stepNumber]) => stepNumber);
  if (stepNumbers.some((stepNumber, index) => stepNumber !== index + 1)) {
    errors.push(
      `${path}: steps are numbered ${stepNumbers.join(", ")}, not 1 to ${stepNumbers.length}`,
    );
  }

  for (const match of text.matchAll(STEP_REF)) {
    const scope = match[1] ?? match[3];
    const { steps, label } = resolveStepScope(scope, path, workflow, refresh, ownSteps);
    for (const stepNumber of (match[2] ?? "").split(/\D+/).map(Number)) {
      if (!steps.some(([existing]) => existing === stepNumber)) {
        errors.push(
          `${path}: "${match[0]}" names step ${stepNumber}, but ${label} has no step ${stepNumber}`,
        );
      }
    }
  }

  for (const [, command = "", flags = ""] of text.matchAll(CLI_CALL)) {
    errors.push(...cliFlagErrors(path, command, flags));
  }
  for (const [, command = "", flags = ""] of text.matchAll(SHORT_CALL)) {
    if (isKnownCommand(command)) {
      errors.push(...cliFlagErrors(path, command, flags));
    }
  }

  if (path !== "SKILL.md" && listedCliPins(text).length > 0) {
    errors.push(
      `${path} pins npx comprehende@<version>; write <cli>, because sync re-pins SKILL.md only`,
    );
  }

  const leak = REPO_LEAK.exec(text);
  if (leak) {
    errors.push(
      `${path}: names this repo's internals ("${leak[0]}"); skill rules must fit any repo`,
    );
  }

  const lockfile = LOCKFILE_RE.exec(text);
  if (lockfile) {
    errors.push(
      `${path}: lists ecosystem lockfile "${lockfile[0]}"; take lockfiles from the diff instead`,
    );
  }
}

/** `powershell.md` replaces each `sh` block of a step, so its step headings and those blocks agree. */
function checkPowershellHeadings(
  powershellMd: string,
  workflow: readonly NumberedStep[],
  refresh: readonly NumberedStep[],
  errors: string[],
): void {
  const scopes: readonly (readonly [readonly NumberedStep[], string])[] = [
    [workflow, "Workflow"],
    [refresh, "Refresh"],
  ];

  for (const [steps, scope] of scopes) {
    const stepsWithShell = steps
      .filter(([, body]) => body.includes("```sh"))
      .map(([stepNumber]) => stepNumber);
    const headings = [...powershellMd.matchAll(new RegExp(`^## ${scope} step (\\d+)$`, "gm"))].map(
      (match) => Number(match[1]),
    );
    if (stepsWithShell.join() !== headings.join()) {
      errors.push(
        `references/powershell.md has "## ${scope} step" headings for ${headings.join(", ") || "none"}, but the ${scope} steps with a sh block are ${stepsWithShell.join(", ") || "none"}`,
      );
    }
  }
}

function checkReachableReferences(files: ReadonlyMap<string, string>, errors: string[]): void {
  const reached = new Set(["SKILL.md"]);
  for (const from of reached) {
    const content = files.get(from) ?? "";
    for (const [, name] of content.matchAll(/references\/([\w.-]+\.md)/g)) {
      const target = `references/${name}`;
      if (!files.has(target)) {
        errors.push(`${from} points to ${target}, which does not exist`);
      } else {
        reached.add(target);
      }
    }
  }

  for (const path of files.keys()) {
    if (path.startsWith("references/") && path.endsWith(".md") && !reached.has(path)) {
      errors.push(`${path} is not reachable from SKILL.md`);
    }
  }
}

function checkSchemaLimits(skillMd: string, errors: string[]): void {
  for (const { name, value, phrases } of SCHEMA_LIMITS) {
    for (const phrase of phrases) {
      const word = phrase.exec(skillMd)?.[1];
      if (!word) {
        errors.push(`SKILL.md no longer matches ${phrase}; update SCHEMA_LIMITS for ${name}`);
        continue;
      }

      const stated = NUMBER_WORDS.includes(word) ? NUMBER_WORDS.indexOf(word) : Number(word);
      if (stated !== value) {
        errors.push(`SKILL.md says "${word}" where the schema's ${name} is ${value}`);
      }
    }
  }
}

/**
 * Checks that the skill's cross-references hold: step references, reachable
 * reference files, CLI commands and flags, reference-file pins, numbers
 * that mirror schema limits, and portability (no repo internals or lockfile lists).
 * `files` maps paths relative to the skill root to their text.
 */
export function skillStructureErrors(files: ReadonlyMap<string, string>): string[] {
  const skillMd = files.get("SKILL.md") ?? "";
  const workflow = numberedSteps(extractSection(skillMd, "Workflow"));
  const refresh = numberedSteps(files.get("references/refresh.md") ?? "");
  const errors: string[] = [];

  for (const [path, text] of files) {
    if (!path.endsWith(".md")) continue;
    checkMarkdownFile(path, text, workflow, refresh, errors);
  }

  const powershellMd = files.get("references/powershell.md");
  if (powershellMd !== undefined) {
    checkPowershellHeadings(powershellMd, workflow, refresh, errors);
  }

  checkReachableReferences(files, errors);
  checkSchemaLimits(skillMd, errors);

  if (!skillMd.includes(SKILL_UPDATE_HINT)) {
    errors.push(
      "SKILL.md update hint changed; adjust SKILL_UPDATE_HINT and scripts/install-local-skill.ts",
    );
  }

  return errors;
}
