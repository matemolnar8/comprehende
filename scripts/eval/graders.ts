import * as z from "zod";
import { focusAnchor, formatAnchor, noteAnchor, noteLetter } from "../../src/schema/anchor.ts";
import type { ReviewDocument } from "../../src/schema/types.ts";
import type { Rubric } from "./case.ts";
import { GRADER_TIMEOUT_MS } from "./constants.ts";
import type { AgentRunResult, runMuseCodeAgent } from "./musecode.ts";

const itemVerdictSchema = z.object({
  yes: z.boolean(),
  quote: z.string().optional(),
});

const bulletVerdictSchema = z.object({
  n: z.number().int(),
  holds: z.boolean(),
  note: z.string().optional(),
});

const rubricReplySchema = z.object({
  must: z.array(itemVerdictSchema),
  good: z.array(itemVerdictSchema),
  mustNot: z.array(itemVerdictSchema),
  bullets: z.array(bulletVerdictSchema),
});

export type ItemVerdict = z.infer<typeof itemVerdictSchema> & { item: string };
export type BulletVerdict = Omit<z.infer<typeof bulletVerdictSchema>, "n"> & {
  where: string;
  bullet: string;
};

export type RubricOutput = {
  must: ItemVerdict[];
  good: ItemVerdict[];
  mustNot: ItemVerdict[];
  bullets: BulletVerdict[];
};

export type RubricCounts = {
  must: { yes: number; total: number };
  good: { yes: number; total: number };
  mustNot: { yes: number; total: number };
  bullets: { holds: number; total: number };
};

export type RubricResult = {
  run: AgentRunResult;
  output: RubricOutput;
  parseError?: string;
};

type ClaimBullet = { where: string; bullet: string };

/** Document lookFor bullets, then each group's attention note, focus captions, line notes, and file notes. */
export function claimBullets(document: ReviewDocument): ClaimBullet[] {
  const bullets = (document.lookFor ?? []).map((bullet) => ({ where: "document lookFor", bullet }));
  for (const group of document.groups) {
    if (group.attention !== undefined) {
      bullets.push({
        where: `group ${group.id} attention ${group.attention.kind}`,
        bullet: group.attention.note,
      });
    }
    for (const range of group.focus ?? []) {
      bullets.push({
        where: `group ${group.id} focus ${formatAnchor(focusAnchor(range))}`,
        bullet: range.caption,
      });
    }
    (group.notes ?? []).forEach((note, i) => {
      bullets.push({
        where: `group ${group.id} note ${noteLetter(i)} ${formatAnchor(noteAnchor(note))}`,
        bullet: note.body,
      });
    });
    for (const [path, note] of Object.entries(group.fileNotes ?? {})) {
      bullets.push({ where: `group ${group.id} file note ${path}`, bullet: note });
    }
  }
  return bullets;
}

export function emptyRubricOutput(): RubricOutput {
  return { must: [], good: [], mustNot: [], bullets: [] };
}

export function rubricCounts(output: {
  must: readonly { yes: boolean }[];
  good: readonly { yes: boolean }[];
  mustNot: readonly { yes: boolean }[];
  bullets: readonly { holds: boolean }[];
}): RubricCounts {
  const yes = (items: readonly { yes: boolean }[]): { yes: number; total: number } => ({
    yes: items.filter((item) => item.yes).length,
    total: items.length,
  });
  return {
    must: yes(output.must),
    good: yes(output.good),
    mustNot: yes(output.mustNot),
    bullets: {
      holds: output.bullets.filter((item) => item.holds).length,
      total: output.bullets.length,
    },
  };
}

/**
 * The model answers rubric items by position and bullets by number. A review can hold over 100
 * bullets, and models miscount a list that long, so a number keeps each verdict on its bullet.
 */
export function parseRubricReply(
  text: string,
  rubric: Rubric,
  bullets: ClaimBullet[],
): RubricOutput {
  const reply = rubricReplySchema.parse(parseJsonReply(text));
  const zip = (
    name: string,
    items: string[],
    verdicts: ItemVerdict[] | z.infer<typeof itemVerdictSchema>[],
  ): ItemVerdict[] => {
    if (verdicts.length !== items.length) {
      throw new Error(`${name} has ${verdicts.length} verdicts for ${items.length} items`);
    }
    return items.map((item, i) => ({ item, ...verdicts[i]! }));
  };
  const verdictByNumber = new Map(reply.bullets.map(({ n, ...verdict }) => [n, verdict]));
  return {
    must: zip("must", rubric.must, reply.must),
    good: zip("good", rubric.good, reply.good),
    mustNot: zip("mustNot", rubric.mustNot, reply.mustNot),
    bullets: bullets.map((bullet, i) => {
      const verdict = verdictByNumber.get(i + 1);
      if (verdict === undefined) {
        throw new Error(`bullets has no verdict for bullet ${i + 1}`);
      }
      return { ...bullet, ...verdict };
    }),
  };
}

export function parseJsonReply(text: string): unknown {
  const candidates = [text.trim(), fencedJson(text), braceSlice(text), lastObject(text)].filter(
    (item) => item !== "",
  );
  const errors: string[] = [];
  for (const candidate of candidates) {
    try {
      return JSON.parse(candidate) as unknown;
    } catch (error) {
      errors.push(error instanceof Error ? error.message : String(error));
    }
  }
  throw new Error(`grader output is not valid JSON: ${errors[0] ?? "empty"}`);
}

export function rubricPrompt(opts: {
  rubric: Rubric;
  bullets: ClaimBullet[];
  packet: string;
}): string {
  const list = (items: string[]): string =>
    items.length === 0 ? "(none)" : items.map((item, i) => `${i + 1}. ${item}`).join("\n");
  const n = {
    must: opts.rubric.must.length,
    good: opts.rubric.good.length,
    mustNot: opts.rubric.mustNot.length,
    bullets: opts.bullets.length,
  };
  return [
    "You grade one Comprehende review document against a rubric. You do not rewrite the review. You answer yes or no per item and quote the review where it applies.",
    "",
    "## Rubric",
    "",
    "Must (facts the review must state):",
    list(opts.rubric.must),
    "",
    "Good (facts that improve the review):",
    list(opts.rubric.good),
    "",
    "Must not (mistakes a review makes on this change):",
    list(opts.rubric.mustNot),
    "",
    "For each Must and Good item, answer yes when the review gives the reader the same fact in its own words, anywhere in its prose: document why, summary, lookFor, part summaries, group why, group summary, group attention, group questions, focus captions, line notes, or file notes. Different wording and different symbol names still count. An item may carry more detail than the review, such as a second reason, a consequence, or a symbol name; the review still states it when it gives the main fact and says nothing that contradicts the rest. Answer no when the review is silent on the main fact, states the opposite, or states a weaker version that changes what the reader would conclude. On yes, quote the review sentence that states it.",
    "For each Must not item, answer yes when the review makes that mistake. On yes, quote the review text that shows it.",
    "",
    "## lookFor bullets, attention notes, focus captions, line notes, and file notes the review wrote",
    "",
    list(opts.bullets.map((item) => `(${item.where}) ${item.bullet}`)),
    "",
    "For each bullet, holds is true when every factual claim in it is true of the code at head, of the frozen sources, and of the commit messages in the packet. Decide from the diffs in the packet where you can. Read a file in the work tree only for a bullet the packet cannot settle, and read at most four files in total. A bullet that says a source says X when the source says something else does not hold. A bullet that describes code that is not at head does not hold. A focus caption or line note also does not hold when the lines it names (path, side, line numbers) do not show what it says, and a file note when its file's diff does not. On false, write one sentence on what head or the source actually does.",
    "",
    "## Packet",
    "",
    "The grading packet is below. It has the review document, the frozen sources, the commit messages in the range, and live diffs for each group. Start from this packet. Do not search for the review or the packet. You may read files in the current git work tree to check a bullet against the code, at most four in total. Do not run shell commands. Do not write files.",
    "",
    opts.packet,
    "",
    "## Reply",
    "",
    "Reply with a JSON object only, no markdown fence:",
    '{"must":[{"yes":true,"quote":"..."}],"good":[{"yes":false}],"mustNot":[{"yes":false}],"bullets":[{"n":1,"holds":true},{"n":2,"holds":false,"note":"..."}]}',
    `must has exactly ${n.must} entries, good ${n.good}, mustNot ${n.mustNot}, each in the order listed above. bullets has one entry for each of the ${n.bullets} numbered bullets, and n is that bullet's number. An empty list stays an empty array.`,
  ].join("\n");
}

export function shouldRetryGraderRun(run: AgentRunResult): boolean {
  return run.status === "finished" && run.text.trim() !== "";
}

export async function runRubricGrader(opts: {
  repoCwd: string;
  model: string;
  apiKey: string;
  rubric: Rubric;
  bullets: ClaimBullet[];
  packet: string;
  /** Required, so no test can start a paid agent by leaving it out. */
  runAgent: typeof runMuseCodeAgent;
}): Promise<RubricResult> {
  const prompt = rubricPrompt(opts);
  // A timeout throws. Turn it into an error status so the trial counts as lost.
  const runOnce = (text: string): Promise<AgentRunResult> =>
    opts
      .runAgent({
        cwd: opts.repoCwd,
        model: opts.model,
        prompt: text,
        apiKey: opts.apiKey,
        readOnly: true,
        timeoutMs: GRADER_TIMEOUT_MS,
      })
      .catch((error: unknown): AgentRunResult => ({
        text: "",
        status: "error",
        durationMs: 0,
        tokens: 0,
        steps: 0,
        toolCalls: [],
        error: error instanceof Error ? error.message : String(error),
      }));
  const parse = (run: AgentRunResult): RubricOutput =>
    parseRubricReply(run.text, opts.rubric, opts.bullets);
  const first = await runOnce(prompt);
  try {
    return { run: first, output: parse(first) };
  } catch (error) {
    // Retry only when the model returned text that is not the expected JSON.
    // A stall or a transport error leaves empty text or an error status;
    // retrying that would spend another full grader timeout for the same outcome.
    if (!shouldRetryGraderRun(first)) {
      return {
        run: first,
        output: emptyRubricOutput(),
        parseError: first.error ?? "grader returned no text",
      };
    }
    const reason = error instanceof Error ? error.message : String(error);
    const retry = await runOnce(
      `${prompt}\n\nYour previous reply was rejected: ${reason}. Return only the JSON object, no markdown, with the exact entry counts.`,
    );
    try {
      return { run: retry, output: parse(retry) };
    } catch (retryError) {
      return {
        run: retry,
        output: emptyRubricOutput(),
        parseError: retryError instanceof Error ? retryError.message : String(retryError),
      };
    }
  }
}

function fencedJson(text: string): string {
  const match = text.match(/```(?:json)?\s*([\s\S]*?)```/u);
  return match?.[1]?.trim() ?? "";
}

/** The model sometimes repeats its answer, as `{...}{...}`. The last object is its final word. */
function lastObject(text: string): string {
  let depth = 0;
  let inString = false;
  let start = -1;
  let last = "";
  for (let i = 0; i < text.length; i += 1) {
    const ch = text[i];
    if (inString) {
      if (ch === "\\") {
        i += 1;
      } else if (ch === '"') {
        inString = false;
      }
    } else if (ch === '"') {
      inString = true;
    } else if (ch === "{") {
      if (depth === 0) {
        start = i;
      }
      depth += 1;
    } else if (ch === "}" && depth > 0) {
      depth -= 1;
      if (depth === 0) {
        last = text.slice(start, i + 1);
      }
    }
  }
  return last;
}

function braceSlice(text: string): string {
  const start = text.indexOf("{");
  const end = text.lastIndexOf("}");
  if (start === -1 || end === -1 || end <= start) {
    return "";
  }
  return text.slice(start, end + 1);
}
