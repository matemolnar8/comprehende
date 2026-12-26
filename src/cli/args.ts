import { BATCH_CHARS } from "../review/batch.ts";

/** The flags each command reads. The parser rejects the rest, and each command's request type exposes only these. */
export const COMMAND_FLAGS = {
  review: ["base", "head", "data"],
  validate: ["data"],
  serve: ["data", "port", "open"],
  export: ["data", "out"],
  digest: ["base", "head"],
  show: ["base", "head", "batch", "hunk", "file"],
  pregroup: ["base", "head", "data", "digest"],
  refresh: ["base", "head", "data"],
  theme: [],
} as const satisfies Record<string, readonly FlagName[]>;

export type CommandName = keyof typeof COMMAND_FLAGS;

type SingleFlags = {
  base?: string;
  head?: string;
  data?: string;
  out?: string;
  batch?: number;
  port: number;
  open: boolean;
  digest: boolean;
};

type FlagName = keyof SingleFlags | "hunk" | "file";

export type ShowTarget = { kind: "hunk"; ref: string } | { kind: "file"; path: string };

export type ShowRequest =
  | { kind: "batch"; batch: number }
  | { kind: "targets"; targets: readonly [ShowTarget, ...ShowTarget[]] };

type SimpleCommand = Exclude<CommandName, "show">;

export type CommandRequest =
  | {
      [C in SimpleCommand]: { kind: "command"; command: C; cwd: string } & Pick<
        SingleFlags,
        (typeof COMMAND_FLAGS)[C][number]
      >;
    }[SimpleCommand]
  | {
      kind: "command";
      command: "show";
      cwd: string;
      base?: string;
      head?: string;
      show: ShowRequest;
    };

export type CliRequest =
  | { kind: "help"; command?: CommandName }
  | { kind: "version" }
  | { kind: "error"; message: string }
  | CommandRequest;

export const DEFAULT_PORT = 4567;

export class ArgError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "ArgError";
  }
}

const FLAG_HELP: Record<FlagName, readonly [usage: string, description: string]> = {
  base: ["--base <ref>", "Base ref (default: origin/HEAD, else main, master, or trunk)"],
  head: ["--head <ref>", "Head ref (default: HEAD)"],
  data: ["--data <path>", "Review document path"],
  out: ["--out <dir>", "Output directory for export"],
  batch: ["--batch <n>", "1-based reading batch (cannot combine with --hunk/--file)"],
  hunk: ["--hunk <ref>", "Hunk ref (path@oldStart+newStart or rename ref, repeatable)"],
  file: ["--file <path>", "File path to show in full (repeatable)"],
  port: ["--port <n>", `Listen port (default: ${DEFAULT_PORT}, 0 for ephemeral)`],
  open: ["--open", "Open the UI in a browser"],
  digest: [
    "--digest",
    "Print digest and exact Git facts with pregroup (inlines batch 1 or writes batch files)",
  ],
};

const COMMAND_DOCS: Record<
  CommandName,
  { signature: string; description: string; examples: readonly string[] }
> = {
  review: {
    signature: "[--base <ref>] [--head <ref>] --data <review.json>",
    description:
      "Write a covering skeleton (every live hunk ref, stub prose). Fill prose, then validate.",
    examples: [
      "comprehende review --data /tmp/review.json",
      "comprehende review --base origin/main --head HEAD --data /tmp/review.json",
    ],
  },
  digest: {
    signature: "[--base <ref>] [--head <ref>]",
    description:
      "Print batch count, size guess, bucket totals, file lines (kind, hunks, symbols), and rename dirs.",
    examples: ["comprehende digest", "comprehende digest --base main --head feat/my-branch"],
  },
  show: {
    signature: "[--base <ref>] [--head <ref>] --batch <n> | (--hunk <ref> | --file <path>)...",
    description: `Print numbered patches for a reading batch (~${BATCH_CHARS.toLocaleString("en-US")} chars; skips pure renames/copies/moves/generated/lockfiles/images/binaries/mirrors) or specific hunks/files. Quote rename refs: "old -> new@1+1".`,
    examples: [
      "comprehende show --batch 1",
      "comprehende show --file src/app.ts --hunk src/lib.ts@12+14",
      'comprehende show --hunk "src/util.ts -> src/helpers.ts@1+1"',
    ],
  },
  pregroup: {
    signature: "[--base <ref>] [--head <ref>] --data <review.json> [--digest]",
    description:
      "Write a draft review (mirrors, mechanical, change). With --digest, print digest and exact Git facts, inlining batch 1 or writing batch files beside --data.",
    examples: [
      "comprehende pregroup --data /tmp/review.json --digest",
      "comprehende pregroup --base origin/main --head HEAD --data /tmp/review.json",
    ],
  },
  refresh: {
    signature: "[--base <ref>] [--head <ref>] --data <review.json>",
    description:
      "Carry a review to current commits, print delta, inline small deltas, and keep previous review beside it.",
    examples: [
      "comprehende refresh --data /tmp/review.json",
      "comprehende refresh --data /tmp/review.json --head origin/feat",
    ],
  },
  validate: {
    signature: "--data <review.json>",
    description:
      'Check schema, refs (including rename refs like "old -> new@1+1"), coverage, anchors, citations, and stubs.',
    examples: ["comprehende validate --data /tmp/review.json"],
  },
  serve: {
    signature: "--data <review.json> [--port <n>] [--open]",
    description: "Serve the local UI on 127.0.0.1 (pins commit SHAs at startup).",
    examples: [
      "comprehende serve --data /tmp/review.json --open",
      "comprehende serve --data /tmp/review.json --port 0",
    ],
  },
  export: {
    signature: "--data <review.json> --out <dir>",
    description: "Write a static site (UI + frozen JSON/images, no git required at view time).",
    examples: ["comprehende export --data /tmp/review.json --out /tmp/review-site"],
  },
  theme: {
    signature: "",
    description:
      "Check .comprehende/theme.json in repo and home for schema and WCAG 4.5:1 contrast.",
    examples: ["comprehende theme"],
  },
};

const COMMAND_ORDER: readonly CommandName[] = [
  "review",
  "digest",
  "show",
  "pregroup",
  "refresh",
  "validate",
  "serve",
  "export",
  "theme",
];

export const USAGE = [
  "Usage: comprehende <command> [options]",
  "",
  "Run inside the git repository under review. Cwd is the repo.",
  "",
  "Commands:",
  ...COMMAND_ORDER.map(
    (command) =>
      `  ${command.padEnd(9)} ${COMMAND_DOCS[command].signature}\n            ${COMMAND_DOCS[command].description}`,
  ),
  "",
  "Options:",
  ...Object.values(FLAG_HELP).map(([usage, description]) => `  ${usage.padEnd(16)} ${description}`),
  "  -h, --help       Show this help",
  "  -v, --version    Show version",
  "",
  "Run 'comprehende <command> --help' for command-specific options and examples.",
  "",
].join("\n");

export function commandUsage(command: CommandName): string {
  const { signature, description, examples } = COMMAND_DOCS[command];
  const flags = COMMAND_FLAGS[command];
  const optionLines =
    flags.length > 0
      ? flags.map((flag) => `  ${FLAG_HELP[flag][0].padEnd(14)} ${FLAG_HELP[flag][1]}`)
      : ["  (no options)"];

  return [
    `Usage: comprehende ${command}${signature ? ` ${signature}` : ""}`,
    "",
    description,
    "",
    "Options:",
    ...optionLines,
    "",
    "Examples:",
    ...examples.map((example) => `  ${example}`),
    "",
  ].join("\n");
}

function isCommand(value: string): value is CommandName {
  return Object.hasOwn(COMMAND_FLAGS, value);
}

export function parseArgv(argv: string[], cwd = process.cwd()): CliRequest {
  const args = argv[0] === "--" ? argv.slice(1) : [...argv];
  const [firstArg] = args;
  if (firstArg === undefined) return { kind: "help" };

  if (args.includes("-h") || args.includes("--help")) {
    return isCommand(firstArg) ? { kind: "help", command: firstArg } : { kind: "help" };
  }
  if (args.includes("-v") || args.includes("--version")) {
    return { kind: "version" };
  }

  if (!isCommand(firstArg)) {
    return { kind: "error", message: `Unknown command: ${firstArg}\n\n${USAGE}` };
  }

  try {
    return parseCommand(firstArg, cwd, args.slice(1));
  } catch (error) {
    return { kind: "error", message: error instanceof Error ? error.message : String(error) };
  }
}

type ParsedFlags = {
  values: Map<string, string>;
  booleans: Set<string>;
  targets: ShowTarget[];
};

function parseFlags(command: CommandName, args: readonly string[]): ParsedFlags {
  const acceptedFlags: readonly string[] = COMMAND_FLAGS[command];
  const values = new Map<string, string>();
  const booleans = new Set<string>();
  const targets: ShowTarget[] = [];

  for (let i = 0; i < args.length; i++) {
    const arg = args[i] ?? "";
    if (!arg.startsWith("--")) {
      throw new ArgError(`Unexpected argument: ${arg}\n\n${USAGE}`);
    }

    const equalsIndex = arg.indexOf("=");
    const flagName = arg.slice(2, equalsIndex === -1 ? undefined : equalsIndex);

    if (!acceptedFlags.includes(flagName)) {
      const allowed =
        acceptedFlags.length > 0
          ? acceptedFlags.map((flag) => `--${flag}`).join(", ")
          : "no options";
      throw new ArgError(`${command} does not take --${flagName}. It takes ${allowed}.`);
    }

    if (flagName === "open" || flagName === "digest") {
      if (equalsIndex !== -1) throw new ArgError(`--${flagName} takes no value`);
      booleans.add(flagName);
      continue;
    }

    const flagValue = equalsIndex === -1 ? args[++i] : arg.slice(equalsIndex + 1);
    if (!flagValue || (equalsIndex === -1 && flagValue.startsWith("-"))) {
      throw new ArgError(`--${flagName} requires a value`);
    }

    if (flagName === "hunk") {
      targets.push({ kind: "hunk", ref: flagValue });
    } else if (flagName === "file") {
      targets.push({ kind: "file", path: flagValue });
    } else if (values.has(flagName)) {
      // Reject repeated single-value flags instead of silently keeping only the last value.
      throw new ArgError(
        `--${flagName} given more than once. Give one --${flagName} per ${command} call.`,
      );
    } else {
      values.set(flagName, flagValue);
    }
  }

  return { values, booleans, targets };
}

function parsePort(rawPort: string | undefined): number {
  const port = Number(rawPort ?? DEFAULT_PORT);
  if (!Number.isInteger(port) || port < 0) {
    throw new ArgError("--port must be a non-negative integer");
  }
  return port;
}

function parseShowRequest(
  values: ReadonlyMap<string, string>,
  targets: readonly ShowTarget[],
): ShowRequest {
  const rawBatch = values.get("batch");
  const batch = rawBatch === undefined ? undefined : Number(rawBatch);
  if (batch !== undefined && (!Number.isInteger(batch) || batch < 1)) {
    throw new ArgError("--batch must be a positive integer");
  }

  const [firstTarget, ...restTargets] = targets;
  if (batch !== undefined && firstTarget !== undefined) {
    throw new ArgError("--batch cannot be combined with --hunk or --file.");
  }
  if (batch !== undefined) return { kind: "batch", batch };
  if (firstTarget !== undefined) return { kind: "targets", targets: [firstTarget, ...restTargets] };

  throw new ArgError("show needs --batch <n>, --hunk <ref>, or --file <path>");
}

function parseCommand(command: CommandName, cwd: string, args: string[]): CommandRequest {
  const { values, booleans, targets } = parseFlags(command, args);
  const base = values.get("base");
  const head = values.get("head");
  const data = values.get("data");

  switch (command) {
    case "review":
    case "refresh":
      return { kind: "command", command, cwd, base, head, data };
    case "pregroup":
      return { kind: "command", command, cwd, base, head, data, digest: booleans.has("digest") };
    case "validate":
      return { kind: "command", command, cwd, data };
    case "export":
      return { kind: "command", command, cwd, data, out: values.get("out") };
    case "digest":
      return { kind: "command", command, cwd, base, head };
    case "theme":
      return { kind: "command", command, cwd };
    case "serve":
      return {
        kind: "command",
        command,
        cwd,
        data,
        port: parsePort(values.get("port")),
        open: booleans.has("open"),
      };
    case "show":
      return {
        kind: "command",
        command,
        cwd,
        base,
        head,
        show: parseShowRequest(values, targets),
      };
  }
}
