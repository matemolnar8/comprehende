import { DEFAULT_GRADER_MODEL, DEFAULT_PRODUCER_MODEL } from "./constants.ts";
import { parseProducer, type Producer } from "./producer.ts";

export const EVAL_USAGE = `Usage: pnpm eval -- [options]

Grade Comprehende reviews. An isolated producer follows the next skill. Deterministic checks score the result. One read-only rubric grader also scores unless --no-graders: it answers yes or no per expected.md item and checks each claim the review wrote against head. Grader verdicts do not change the exit code.

Producer and grader run in Muse Code. Producer defaults to ${DEFAULT_PRODUCER_MODEL}; grader defaults to ${DEFAULT_GRADER_MODEL}. A claude-* producer model runs the producer in Claude Code instead, and a cursor/<model> producer model in the Cursor CLI, each with its CLI login only.

Options:
  --case <id>             Run this case (repeatable)
  --tag <tag>             Run cases with this tag
  --repeat <n>            Run each case n times and print a pass count per case
  --jobs <n>              Run n cases at a time. Default 1
  --skill <dir>           Use this skill folder in place of skills-next/comprehende
  --keep                  Keep each case's clone so you can resume the producer session
  --baseline <dir>        Print deltas against a previous eval/runs/<stamp>
  --rescore <dir>         Re-check and regrade eval/runs/<stamp> reviews. No producer
  --json                  Also print summary.json to stdout
  --producer-model <id>   Default ${DEFAULT_PRODUCER_MODEL}. claude-* runs in Claude Code,
                          cursor/<model> in cursor-agent (e.g. cursor/gpt-5.5)
  --producer-effort <lvl> Claude Code effort: low, medium, high, xhigh, or max
  --grader-model <id>     Default ${DEFAULT_GRADER_MODEL}
  --cli-login             Use the muse CLI login (subscription). This is the default
  --use-api-key           Spend MUSE_CODE_API_KEY (pay as you go) instead of the subscription
  --no-graders            Skip the rubric grader
  -h, --help

Runs use the muse CLI login (subscription) by default. --use-api-key spends MUSE_CODE_API_KEY from the environment or .env (a worktree also reads the main checkout's .env) instead; CI passes it. Before a run that spends the Muse subscription, muse usage must show quota left. A quota or login failure stops the run: no new trials start. Writes eval/runs/<stamp>/index.html. Exit 2 when muse usage shows no quota left or a trial is lost (no review, or a grader run that did not finish), else exit 1 when validate fails or a deterministic expect misses. Prose lint is advisory. Compare two runs with pnpm eval:compare <runDirA> <runDirB>.
`;

export const ADD_CASE_USAGE = `Usage: pnpm eval:add -- --pr <github pr url>

Fetch a pull request and write eval/cases/<repo>-<n>/ with frozen sources and empty expect.

Options:
  --pr <url>    GitHub pull request URL
  --id <id>     Case folder name (default: <repo>-<n>)
  --bundle      Also write repo.bundle (base tree plus base..head) so the run never clones the repo
  -h, --help
`;

export type EvalRunRequest =
  | { kind: "help" }
  | { kind: "error"; message: string }
  | {
      kind: "run";
      ids: string[];
      tag?: string;
      baseline?: string;
      json: boolean;
      producer: Producer;
      graderModel: string;
      cliLogin: boolean;
      useApiKey: boolean;
      graders: boolean;
      rescore?: string;
      repeat: number;
      jobs: number;
      skill?: string;
      keep: boolean;
    };

export type AddCaseRequest =
  | { kind: "help" }
  | { kind: "error"; message: string }
  | { kind: "add"; prUrl: string; id?: string; bundle: boolean };

export function parseEvalArgv(argv: string[]): EvalRunRequest {
  const args = argv[0] === "--" ? argv.slice(1) : [...argv];
  if (args.includes("-h") || args.includes("--help")) {
    return { kind: "help" };
  }
  try {
    const ids: string[] = [];
    let tag: string | undefined;
    let baseline: string | undefined;
    let producerModel = DEFAULT_PRODUCER_MODEL;
    let producerEffort: string | undefined;
    let graderModel = DEFAULT_GRADER_MODEL;
    let cliLogin = false;
    let useApiKey = false;
    let json = false;
    let graders = true;
    let rescore: string | undefined;
    let repeat = 1;
    let jobs = 1;
    let skill: string | undefined;
    let keep = false;
    for (let i = 0; i < args.length; i += 1) {
      const arg = args[i];
      if (arg === undefined) {
        continue;
      }
      if (arg === "--json") {
        json = true;
        continue;
      }
      if (arg === "--no-graders") {
        graders = false;
        continue;
      }
      if (arg === "--cli-login") {
        cliLogin = true;
        continue;
      }
      if (arg === "--use-api-key") {
        useApiKey = true;
        continue;
      }
      if (arg === "--keep") {
        keep = true;
        continue;
      }
      if (
        arg === "--case" ||
        arg === "--repeat" ||
        arg === "--jobs" ||
        arg === "--skill" ||
        arg === "--tag" ||
        arg === "--baseline" ||
        arg === "--rescore" ||
        arg === "--producer-model" ||
        arg === "--producer-effort" ||
        arg === "--grader-model"
      ) {
        const value = args[i + 1];
        if (value === undefined || value.startsWith("-")) {
          throw new Error(`${arg} requires a value`);
        }
        i += 1;
        if (arg === "--case") {
          ids.push(value);
        } else if (arg === "--tag") {
          tag = value;
        } else if (arg === "--baseline") {
          baseline = value;
        } else if (arg === "--rescore") {
          rescore = value;
        } else if (arg === "--repeat") {
          repeat = positiveInt(arg, value);
        } else if (arg === "--jobs") {
          jobs = positiveInt(arg, value);
        } else if (arg === "--skill") {
          skill = value;
        } else if (arg === "--producer-model") {
          producerModel = value;
        } else if (arg === "--producer-effort") {
          producerEffort = value;
        } else {
          graderModel = value;
        }
        continue;
      }
      throw new Error(`Unknown option: ${arg}`);
    }
    return {
      kind: "run",
      ids,
      tag,
      baseline,
      json,
      producer: parseProducer(producerModel, producerEffort),
      graderModel,
      cliLogin,
      useApiKey,
      graders,
      rescore,
      repeat,
      jobs,
      skill,
      keep,
    };
  } catch (error) {
    return { kind: "error", message: error instanceof Error ? error.message : String(error) };
  }
}

function positiveInt(flag: string, value: string): number {
  const n = Number(value);
  if (!Number.isInteger(n) || n < 1) {
    throw new Error(`${flag} needs a whole number of 1 or more, got ${value}`);
  }
  return n;
}

export function parseAddCaseArgv(argv: string[]): AddCaseRequest {
  const args = argv[0] === "--" ? argv.slice(1) : [...argv];
  if (args.length === 0 || args.includes("-h") || args.includes("--help")) {
    return { kind: "help" };
  }
  try {
    let prUrl: string | undefined;
    let id: string | undefined;
    let bundle = false;
    for (let i = 0; i < args.length; i += 1) {
      const arg = args[i];
      if (arg === undefined) {
        continue;
      }
      if (arg === "--bundle") {
        bundle = true;
        continue;
      }
      if (arg === "--pr" || arg === "--id") {
        const value = args[i + 1];
        if (value === undefined || value.startsWith("-")) {
          throw new Error(`${arg} requires a value`);
        }
        i += 1;
        if (arg === "--pr") {
          prUrl = value;
        } else {
          id = value;
        }
        continue;
      }
      throw new Error(`Unknown option: ${arg}`);
    }
    if (prUrl === undefined) {
      throw new Error("--pr is required");
    }
    return { kind: "add", prUrl, id, bundle };
  } catch (error) {
    return { kind: "error", message: error instanceof Error ? error.message : String(error) };
  }
}
