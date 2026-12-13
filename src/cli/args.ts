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

type RepeatableFlagName = "hunk" | "file";
type FlagName = keyof SingleFlags | RepeatableFlagName;

export type ShowTarget = { kind: "hunk"; ref: string } | { kind: "file"; path: string };

export type ShowRequest =
  | { kind: "batch"; batch: number }
  | { kind: "targets"; targets: readonly [ShowTarget, ...ShowTarget[]] };

type SimpleCommandName = Exclude<CommandName, "show">;

export type CommandRequest =
  | {
      [C in SimpleCommandName]: { kind: "command"; command: C; cwd: string } & Pick<
        SingleFlags,
        (typeof COMMAND_FLAGS)[C][number]
      >;
    }[SimpleCommandName]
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

export const USAGE = `Usage: comprehende <command> [options]

Run inside the git repository under review. Cwd is the repo.

Commands:
  review    [--base <ref>] [--head <ref>] --data <review.json>
            Write a covering skeleton (every hunk ref, stub prose). Does not
            invent a review. Fill title, groups, and summaries, then validate.

  digest    [--base <ref>] [--head <ref>]
            Print how many batches to read, a size guess, bucket totals
            (Code/Tests/Docs/Mechanical), one line per changed file (kind,
            hunks, symbols), and one line per directory of renames.
            No patch text. Group from this; fetch patch with show.

  show      [--base <ref>] [--head <ref>] --batch <n> | (--hunk <ref> | --file <path>)...
            Print patches for one or more hunks (path@oldStart+newStart) or files,
            in the order given. Repeat or combine --hunk and --file in one call.
            --batch prints batch n of the files to read, about ${BATCH_CHARS.toLocaleString("en-US")}
            characters each. It skips renames and copies with no edits, moves,
            generated files, lockfiles, images, binaries, and repeats of the
            same change. Batch 1 lists the skipped files.

  pregroup  [--base <ref>] [--head <ref>] --data <review.json> [--digest]
            Write a draft review: repeated changes, mechanical files, and the
            rest in one group. The size is a guess from changed lines. Accept,
            split, and write the prose. With --digest, print the digest to
            stdout and inline batch 1 when it fits in one tool result.

  refresh   [--base <ref>] [--head <ref>] --data <review.json>
            Carry a review over to the commits its refs resolve to now. Refs
            follow their hunks, gone refs are dropped, new hunks land in a draft
            update group. Prints what changed and inlines new and changed hunks
            when they fit in one tool result.

  validate  --data <review.json>
            Check schema, ref resolution, hunk coverage, and source citations

  serve     --data <review.json> [--port <n>] [--open]
            Serve the local UI on 127.0.0.1 (pins commit SHAs at start)

  export    --data <review.json> --out <dir>
            Write a static site (same UI + frozen git payloads). Highlighters only
            for languages in the review. No server after that.

  theme     Check UI theme schema, warn about pairs below WCAG 4.5:1 contrast,
            and print the files they come from: .comprehende/theme.json in the
            repository and in the home folder. serve and export apply the
            repository one first; the Display menu switches between them.

Options:
  --base <ref>     Base ref (default: origin/HEAD, else main, master, or trunk)
  --head <ref>     Head ref (default: HEAD)
  --data <path>    Review document path
  --out <dir>      Output directory for export
  --batch <n>      Batch number for show (1-based)
  --hunk <ref>     Hunk ref for show (repeatable)
  --file <path>    File path for show (repeatable)
  --port <n>       Listen port (default: ${DEFAULT_PORT}, 0 for ephemeral)
  --open           Open the UI in a browser
  --digest         Print the digest with pregroup (inlines batch 1 when small)
  -h, --help       Show this help
  -v, --version    Show version

Diffs come from git objects at the pinned SHAs. The review document is interpretation only.
Serve resolves refs when it starts. A later checkout does not change that review.
Run 'comprehende <command> --help' for command-specific options and examples.
`;

const COMMAND_USAGE: Record<CommandName, string> = {
  review: `Usage: comprehende review [--base <ref>] [--head <ref>] --data <review.json>

Write a covering skeleton (every live hunk ref, stub prose). Does not invent
a review. Fill title, groups, and summaries, then run validate.

Options:
  --base <ref>   Base ref (default: origin/HEAD, else main, master, or trunk)
  --head <ref>   Head ref (default: HEAD)
  --data <path>  Output review document path (required)

Examples:
  comprehende review --data /tmp/review.json
  comprehende review --base origin/main --head HEAD --data /tmp/review.json
`,
  digest: `Usage: comprehende digest [--base <ref>] [--head <ref>]

Print batch count, size guess, bucket totals (Code/Tests/Docs/Mechanical),
one line per changed file (kind, hunks, symbols), and collapsed rename dirs.
No patch text. Group from this; fetch patches with show.

Options:
  --base <ref>   Base ref (default: origin/HEAD, else main, master, or trunk)
  --head <ref>   Head ref (default: HEAD)

Examples:
  comprehende digest
  comprehende digest --base main --head feat/my-branch
`,
  show: `Usage: comprehende show [--base <ref>] [--head <ref>] --batch <n> | (--hunk <ref> | --file <path>)...

Print numbered patches for a reading batch or for one or more hunks or files,
in the order given. Repeat or combine --hunk and --file in one call.
--batch prints batch n (~${BATCH_CHARS.toLocaleString("en-US")} chars each). It skips renames and copies with no
edits, moves, generated files, lockfiles, images, binaries, and repeats of the
same change. Batch 1 lists the skipped files.
Quote rename hunk refs that contain spaces or arrows: "old -> new@1+1".

Options:
  --base <ref>   Base ref (default: origin/HEAD, else main, master, or trunk)
  --head <ref>   Head ref (default: HEAD)
  --batch <n>    1-based reading batch number (cannot combine with --hunk/--file)
  --hunk <ref>   Hunk ref (path@oldStart+newStart or "old -> new@oldStart+newStart", repeatable)
  --file <path>  File path to show in full (repeatable)

Examples:
  comprehende show --batch 1
  comprehende show --file src/app.ts --hunk src/lib.ts@12+14
  comprehende show --hunk "src/util.ts -> src/helpers.ts@1+1"
`,
  pregroup: `Usage: comprehende pregroup [--base <ref>] [--head <ref>] --data <review.json> [--digest]

Write a covering draft review with deterministic groups (mirror clusters,
mechanical files, and the remaining change). With --digest, print the digest
and inline batch 1 when it fits in one tool result.

Options:
  --base <ref>   Base ref (default: origin/HEAD, else main, master, or trunk)
  --head <ref>   Head ref (default: HEAD)
  --data <path>  Output draft review document path (required)
  --digest       Print the digest to stdout (inlines batch 1 when small)

Examples:
  comprehende pregroup --data /tmp/review.json --digest
  comprehende pregroup --base origin/main --head HEAD --data /tmp/review.json
`,
  refresh: `Usage: comprehende refresh [--base <ref>] [--head <ref>] --data <review.json>

Carry an existing review over to the commits its refs resolve to now. Unchanged
hunks follow their refs, gone refs drop, and new hunks land in a draft update
group. Prints what changed, inlines new and changed hunks when they fit in one
tool result, and saves the previous review beside <review.json> for the What
changed view.

Options:
  --base <ref>   Override base ref recorded in the review document
  --head <ref>   Override head ref recorded in the review document
  --data <path>  Existing review document path (required)

Examples:
  comprehende refresh --data /tmp/review.json
  comprehende refresh --data /tmp/review.json --head origin/feat
`,
  validate: `Usage: comprehende validate --data <review.json>

Check schema, hunk ref resolution (path, directory, and located refs including
rename refs like "old -> new@1+1"), full live hunk coverage, anchor ranges,
source citations, and unfilled draft stubs.

Options:
  --data <path>  Review document path to validate (required)

Examples:
  comprehende validate --data /tmp/review.json
`,
  serve: `Usage: comprehende serve --data <review.json> [--port <n>] [--open]

Serve the local review UI on 127.0.0.1. Resolves base/head refs to commit SHAs
at startup so later checkouts do not change the served review.

Options:
  --data <path>  Review document path (required)
  --port <n>     Listen port (default: ${DEFAULT_PORT}, 0 for ephemeral)
  --open         Open the URL in the default browser

Examples:
  comprehende serve --data /tmp/review.json --open
  comprehende serve --data /tmp/review.json --port 0
`,
  export: `Usage: comprehende export --data <review.json> --out <dir>

Write a self-contained static site (same UI + frozen JSON payloads and images,
no git required at view time). Ships syntax highlighters only for languages
present in the review.

Options:
  --data <path>  Review document path (required)
  --out <dir>    Output directory (required)

Examples:
  comprehende export --data /tmp/review.json --out /tmp/review-site
`,
  theme: `Usage: comprehende theme

Validate UI theme schema, warn on colour pairs below WCAG 4.5:1 contrast, and
print the loaded theme files (.comprehende/theme.json in repo root and home).
serve and export apply the repository one first; the Display menu switches
between them.

Options:
  (no options)

Examples:
  comprehende theme
`,
};

export function commandUsage(command: CommandName): string {
  return COMMAND_USAGE[command];
}

export function parseArgv(argv: string[], cwd = process.cwd()): CliRequest {
  const args = argv[0] === "--" ? argv.slice(1) : [...argv];
  if (args.length === 0) {
    return { kind: "help" };
  }
  if (args.includes("-h") || args.includes("--help")) {
    const first = args[0];
    if (first !== undefined && isCommand(first)) {
      return { kind: "help", command: first };
    }
    return { kind: "help" };
  }
  if (args.includes("-v") || args.includes("--version")) {
    return { kind: "version" };
  }

  const command = args[0];
  if (command === undefined) {
    return { kind: "help" };
  }
  if (!isCommand(command)) {
    return { kind: "error", message: `Unknown command: ${command}\n\n${USAGE}` };
  }

  try {
    return parseCommand(command, cwd, args.slice(1));
  } catch (error) {
    return { kind: "error", message: error instanceof Error ? error.message : String(error) };
  }
}

function isCommand(value: string): value is CommandName {
  return Object.hasOwn(COMMAND_FLAGS, value);
}

function parseCommand(command: CommandName, cwd: string, args: string[]): CommandRequest {
  const accepted: readonly string[] = COMMAND_FLAGS[command];
  const values = new Map<string, string>();
  const targets: ShowTarget[] = [];
  let open = false;
  let digest = false;
  for (let i = 0; i < args.length; i += 1) {
    const arg = args[i] ?? "";
    if (!arg.startsWith("--")) {
      throw new ArgError(`Unexpected argument: ${arg}\n\n${USAGE}`);
    }
    const eq = arg.indexOf("=");
    const name = arg.slice(2, eq === -1 ? undefined : eq);
    if (!accepted.includes(name)) {
      const takes =
        accepted.length === 0 ? "no options" : accepted.map((flag) => `--${flag}`).join(", ");
      throw new ArgError(`${command} does not take --${name}. It takes ${takes}.`);
    }
    if (name === "open") {
      if (eq !== -1) {
        throw new ArgError("--open takes no value");
      }
      open = true;
      continue;
    }
    if (name === "digest") {
      if (eq !== -1) {
        throw new ArgError("--digest takes no value");
      }
      digest = true;
      continue;
    }
    const value = eq === -1 ? args[i + 1] : arg.slice(eq + 1);
    if (eq === -1) {
      i += 1;
    }
    if (value === undefined || value === "" || (eq === -1 && value.startsWith("-"))) {
      throw new ArgError(`--${name} requires a value`);
    }
    if (name === "hunk") {
      targets.push({ kind: "hunk", ref: value });
      continue;
    }
    if (name === "file") {
      targets.push({ kind: "file", path: value });
      continue;
    }
    // Reject repeated single-value flags instead of silently keeping only the last value.
    if (values.has(name)) {
      throw new ArgError(`--${name} given more than once. Give one --${name} per ${command} call.`);
    }
    values.set(name, value);
  }

  switch (command) {
    case "review":
    case "refresh":
      return {
        kind: "command",
        command,
        cwd,
        base: values.get("base"),
        head: values.get("head"),
        data: values.get("data"),
      };
    case "pregroup":
      return {
        kind: "command",
        command,
        cwd,
        base: values.get("base"),
        head: values.get("head"),
        data: values.get("data"),
        digest,
      };
    case "validate":
      return { kind: "command", command, cwd, data: values.get("data") };
    case "serve": {
      const port = Number(values.get("port") ?? String(DEFAULT_PORT));
      if (!Number.isInteger(port) || port < 0) {
        throw new ArgError("--port must be a non-negative integer");
      }
      return { kind: "command", command, cwd, data: values.get("data"), port, open };
    }
    case "export":
      return { kind: "command", command, cwd, data: values.get("data"), out: values.get("out") };
    case "digest":
      return {
        kind: "command",
        command,
        cwd,
        base: values.get("base"),
        head: values.get("head"),
      };
    case "show":
      return {
        kind: "command",
        command,
        cwd,
        base: values.get("base"),
        head: values.get("head"),
        show: parseShowRequest(values.get("batch"), targets),
      };
    case "theme":
      return { kind: "command", command, cwd };
  }
}

function parseShowRequest(batchValue: string | undefined, targets: ShowTarget[]): ShowRequest {
  const batch = batchValue === undefined ? undefined : Number(batchValue);
  if (batch !== undefined && (!Number.isInteger(batch) || batch < 1)) {
    throw new ArgError("--batch must be a positive integer");
  }
  const [first, ...rest] = targets;
  if (batch !== undefined && first !== undefined) {
    throw new ArgError("--batch cannot be combined with --hunk or --file.");
  }
  if (batch !== undefined) {
    return { kind: "batch", batch };
  }
  if (first === undefined) {
    throw new ArgError("show needs --batch <n>, --hunk <ref>, or --file <path>");
  }
  return { kind: "targets", targets: [first, ...rest] };
}
