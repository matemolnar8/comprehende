import * as z from "zod";
import { parseHunkRefString, parseStoredHunkRef } from "./identity.ts";
import { sourceCitationErrors } from "./source.ts";
import {
  ATTENTION_KINDS,
  FOCUS_MAX_LINES,
  GROUP_ID_PATTERN,
  NOTES_MAX,
  QUESTIONS_MAX,
  REVIEW_SIZES,
  SOURCE_KINDS,
  WINDOWS_RESERVED_GROUP_ID_PATTERN,
} from "./types.ts";

const SCHEMA_ID = "https://github.com/matemolnar8/comprehende/src/schema/review.schema.json";

const objectError = (issue: { code?: string }) =>
  issue.code === "invalid_type" ? "must be an object" : undefined;

const strictObject = <T extends z.ZodRawShape>(shape: T) =>
  z.strictObject(shape, { error: objectError });

const withDescription = <T extends z.ZodType>(schema: T, description?: string) =>
  description === undefined ? schema : schema.meta({ description });

const nonEmptyString = (description?: string) =>
  withDescription(
    z
      .string({ error: () => "must be a string" })
      .min(1, { error: "must be a non-empty string" })
      .refine((value) => value.trim() !== "", { error: "must be a non-empty string" }),
    description,
  );

const stringList = (description?: string) =>
  withDescription(
    z.array(nonEmptyString(), { error: "must be an array of strings" }).optional(),
    description,
  );

const lineNumber = (description: string) =>
  z
    .int({ error: "must be a positive integer" })
    .min(1, { error: "must be a positive integer" })
    .meta({ description });

const lineSide = z
  .enum(["old", "new"], { error: "must be old or new" })
  .meta({ description: "old: base file line. new: head file line." });

function addIssue(
  ctx: z.core.ParsePayload<unknown>,
  message: string,
  path: PropertyKey[] = [],
): void {
  ctx.issues.push({ code: "custom", message, path, input: ctx.value });
}

const hunkRefStringSchema = nonEmptyString(
  "Git path, directory ending in /, or path@oldStart+newStart (old -> new@oldStart+newStart for renames).",
).check((ctx) => {
  if (parseHunkRefString(ctx.value) === undefined) {
    addIssue(ctx, "must be a path, dir/, or path@oldStart+newStart");
  }
});

const reviewSourceSchema = strictObject({
  baseRef: nonEmptyString(),
  headRef: nonEmptyString(),
  range: nonEmptyString().optional(),
  baseSha: nonEmptyString("Base commit SHA when written.").optional(),
  headSha: nonEmptyString("Head commit SHA when written.").optional(),
});

const baseSourceFields = {
  id: nonEmptyString(),
  label: nonEmptyString("Short UI label (e.g. #24, alice on PR #32)."),
  title: nonEmptyString().optional(),
  gist: nonEmptyString(
    "Short phrase on why this source matters; omit when title says it.",
  ).optional(),
  part: nonEmptyString("Independent story name matching group part.").optional(),
};

const prCommentRequiredError = (issue: { input?: unknown }) =>
  issue.input === undefined ? "is required on pr-comment sources" : "must be a string";

const linkedSourceSchema = strictObject({
  ...baseSourceFields,
  kind: z.enum(["ticket", "pr", "commit"]),
  url: nonEmptyString("Omit for transcripts.").optional(),
});

const transcriptSourceSchema = strictObject({
  ...baseSourceFields,
  kind: z.literal("transcript"),
});

const prCommentSourceSchema = strictObject({
  ...baseSourceFields,
  kind: z.literal("pr-comment"),
  url: nonEmptyString("Omit for transcripts.").optional(),
  author: z
    .string({ error: prCommentRequiredError })
    .min(1, { error: "must be a non-empty string" })
    .refine((value) => value.trim() !== "", { error: "must be a non-empty string" })
    .meta({ description: "pr-comment only." }),
  body: z
    .string({ error: prCommentRequiredError })
    .meta({ description: "pr-comment only. Copied verbatim." }),
  path: nonEmptyString("pr-comment only. Git path for line pin.").optional(),
  side: lineSide.optional(),
  line: lineNumber("pr-comment only. 1-based line on that side.").optional(),
}).check((ctx) => {
  const presentFields = [ctx.value.path, ctx.value.side, ctx.value.line].filter(
    (value) => value !== undefined,
  ).length;
  if (presentFields > 0 && presentFields !== 3) {
    addIssue(ctx, "line pin needs path, side, and line together");
  }
});

export const sourceSchema = z
  .discriminatedUnion("kind", [linkedSourceSchema, transcriptSourceSchema, prCommentSourceSchema])
  .meta({ id: "source" });

const attentionSchema = strictObject({
  kind: z
    .enum(ATTENTION_KINDS, { error: () => `must be one of ${ATTENTION_KINDS.join(", ")}` })
    .meta({ description: "contract, tradeoff, product, or risk." }),
  note: nonEmptyString("What head does, where it matters, and the decision."),
});

const questionsError = `must be an array of at most ${QUESTIONS_MAX} non-empty strings`;

export const focusSchema = strictObject({
  path: nonEmptyString("Git path of a file this group covers."),
  side: lineSide,
  start: lineNumber("First line, 1-based."),
  end: lineNumber(`Last line, inclusive. At most ${FOCUS_MAX_LINES} lines from start.`),
  caption: nonEmptyString("One sentence: what these lines show."),
}).check((ctx) => {
  const { start, end } = ctx.value;
  if (end < start) {
    addIssue(ctx, "must not be before start", ["end"]);
  } else if (end - start + 1 > FOCUS_MAX_LINES) {
    addIssue(ctx, `range spans ${end - start + 1} lines; at most ${FOCUS_MAX_LINES}`, ["end"]);
  }
});

export const noteSchema = strictObject({
  path: nonEmptyString("Git path of a file this group covers."),
  side: lineSide,
  line: lineNumber("1-based line inside a hunk this group covers."),
  body: nonEmptyString("What the code alone does not say."),
});

export const fileNotesSchema = z.record(nonEmptyString(), nonEmptyString(), {
  error: "must be an object of strings",
});

const groupSchema = strictObject({
  id: z
    .string({ error: () => "must be a string" })
    .regex(GROUP_ID_PATTERN, {
      error: "must be a lowercase slug of letters, digits, and hyphens (for example, auth-fix)",
    })
    .refine((value) => !WINDOWS_RESERVED_GROUP_ID_PATTERN.test(value), {
      error:
        "must not be a Windows reserved device name (con, prn, aux, nul, com1-9, lpt1-9); use a descriptive lowercase slug",
    })
    .meta({ description: "Lowercase slug (no Windows reserved device names)." }),
  title: nonEmptyString(),
  why: nonEmptyString("Group-specific reason from a source.").optional(),
  summary: z
    .string({ error: () => "must be a string" })
    .meta({ description: "What this group does." }),
  attention: attentionSchema
    .optional()
    .meta({ description: "One reviewer judgment call; most groups have none." }),
  questions: z
    .array(nonEmptyString(), { error: questionsError })
    .max(QUESTIONS_MAX, { error: questionsError })
    .optional()
    .meta({
      description: `At most ${QUESTIONS_MAX} intent questions left open by code and sources.`,
    }),
  focus: z.array(focusSchema, { error: "must be an array" }).optional(),
  notes: z
    .array(noteSchema, { error: "must be an array" })
    .max(NOTES_MAX, { error: `must hold at most ${NOTES_MAX} notes` })
    .optional(),
  fileNotes: fileNotesSchema.optional(),
  dependsOn: stringList("Earlier group ids in the same story."),
  part: nonEmptyString("Independent story name matching parts[].name.").optional(),
  sources: stringList("Source ids used by this group."),
  suggestedOrder: z
    .number({ error: "must be a finite number" })
    .finite({ error: "must be a finite number" }),
  hunkRefs: z.array(hunkRefStringSchema, { error: "must be an array" }),
});

const reviewPartSchema = strictObject({ name: nonEmptyString(), summary: nonEmptyString() });

const reviewDocumentObject = strictObject({
  version: z.literal(1, { error: "must be 1" }),
  size: z.enum(REVIEW_SIZES, { error: () => `must be one of ${REVIEW_SIZES.join(", ")}` }),
  source: reviewSourceSchema,
  previous: nonEmptyString("Sibling file name of the prior review written by refresh.").optional(),
  title: nonEmptyString(),
  summary: nonEmptyString(),
  why: nonEmptyString().optional(),
  sources: z.array(sourceSchema, { error: "must be an array" }).optional(),
  lookFor: stringList("Source divergences, manual steps, and reviewer instructions."),
  parts: z.array(reviewPartSchema, { error: "must be an array" }).optional(),
  groups: z.array(groupSchema, { error: "must be an array" }),
}).meta({
  title: "Comprehende ReviewDocument",
  description: "Interpretation only: title, groups, summaries, and hunk pointers.",
});

// Older documents hold group findings in lookFor. Load them; validate asks for attention instead.
/** What a document may hold on disk and in api/review.json: legacy group lookFor round-trips. */
const storedDocumentObject = reviewDocumentObject.extend({
  groups: z.array(groupSchema.extend({ lookFor: stringList() }), { error: "must be an array" }),
});

function checkDuplicateIds(
  ctx: z.core.ParsePayload<unknown>,
  ids: readonly string[],
  kind: "source" | "group",
): void {
  const seen = new Set<string>();
  for (const id of ids) {
    if (seen.has(id)) addIssue(ctx, `duplicate ${kind} id "${id}"`);
    seen.add(id);
  }
}

function checkDependencyCycles(
  ctx: z.core.ParsePayload<unknown>,
  depsByGroup: ReadonlyMap<string, readonly string[]>,
): void {
  const visitState = new Map<string, "visiting" | "done">();
  const reportedCycles = new Set<string>();

  const visit = (id: string, stack: string[]) => {
    visitState.set(id, "visiting");
    stack.push(id);

    for (const dep of depsByGroup.get(id) ?? []) {
      if (dep === id || !depsByGroup.has(dep)) continue;
      if (visitState.get(dep) === "visiting") {
        const cycle = [...stack.slice(stack.indexOf(dep)), dep];
        const key = [...new Set(cycle)].sort().join("\0");
        if (!reportedCycles.has(key)) {
          reportedCycles.add(key);
          addIssue(ctx, `groups id "${dep}" dependsOn cycle: ${cycle.join(" -> ")}`);
        }
      } else if (!visitState.has(dep)) {
        visit(dep, stack);
      }
    }

    stack.pop();
    visitState.set(id, "done");
  };

  for (const id of depsByGroup.keys()) {
    if (!visitState.has(id)) visit(id, []);
  }
}

function validateDocumentRelations(
  ctx: z.core.ParsePayload<z.infer<typeof storedDocumentObject>>,
): void {
  const doc = ctx.value;
  checkDuplicateIds(
    ctx,
    (doc.sources ?? []).map((source) => source.id),
    "source",
  );
  checkDuplicateIds(
    ctx,
    doc.groups.map((group) => group.id),
    "group",
  );

  const knownGroups = new Set(doc.groups.map((group) => group.id));
  const knownSources = new Set((doc.sources ?? []).map((source) => source.id));
  const partByGroup = new Map(doc.groups.map((group) => [group.id, group.part]));
  const formatPart = (part: string | undefined) => (part === undefined ? "no part" : `"${part}"`);

  for (const group of doc.groups) {
    for (const dep of group.dependsOn ?? []) {
      if (dep === group.id) {
        addIssue(ctx, `groups id "${group.id}" depends on itself`);
      } else if (!knownGroups.has(dep)) {
        addIssue(ctx, `groups id "${group.id}" dependsOn unknown group "${dep}"`);
      } else if (partByGroup.get(dep) !== group.part) {
        addIssue(
          ctx,
          `groups id "${group.id}" dependsOn "${dep}" across parts (${formatPart(group.part)} vs ${formatPart(partByGroup.get(dep))})`,
        );
      }
    }

    const seenSources = new Set<string>();
    for (const sourceId of group.sources ?? []) {
      if (seenSources.has(sourceId)) {
        addIssue(ctx, `groups id "${group.id}" lists source "${sourceId}" twice`);
      }
      seenSources.add(sourceId);
      if (!knownSources.has(sourceId)) {
        addIssue(ctx, `groups id "${group.id}" sources unknown id "${sourceId}"`);
      }
    }
  }

  const depsByGroup = new Map<string, readonly string[]>();
  for (const group of doc.groups) {
    if (!depsByGroup.has(group.id)) depsByGroup.set(group.id, group.dependsOn ?? []);
  }
  checkDependencyCycles(ctx, depsByGroup);

  const normalizedDoc: ReviewDocument = {
    ...doc,
    groups: doc.groups.map(({ lookFor: _lookFor, ...group }) => ({
      ...group,
      hunkRefs: group.hunkRefs.map(parseStoredHunkRef),
    })),
  };
  for (const error of sourceCitationErrors(normalizedDoc)) {
    addIssue(ctx, error);
  }

  const usedParts = new Set(
    doc.groups.flatMap((group) => (group.part !== undefined ? [group.part] : [])),
  );
  const listedParts = new Set<string>();
  for (const part of doc.parts ?? []) {
    if (listedParts.has(part.name)) addIssue(ctx, `duplicate parts name "${part.name}"`);
    listedParts.add(part.name);
    if (!usedParts.has(part.name)) {
      addIssue(ctx, `parts name "${part.name}" is not used by any group`);
    }
  }
  for (const name of usedParts) {
    if (!listedParts.has(name)) addIssue(ctx, `part "${name}" has no matching parts[] entry`);
  }
}

export const reviewDocumentSchema = storedDocumentObject
  .check(validateDocumentRelations)
  .transform((doc) => ({
    ...doc,
    groups: doc.groups.map(({ lookFor, ...group }) => ({
      ...group,
      ...(lookFor?.length ? { legacyLookFor: lookFor } : {}),
      hunkRefs: group.hunkRefs.map(parseStoredHunkRef),
    })),
  }));

export type { HunkRef, ReviewHunkRef } from "./identity.ts";
export type GroupSchemaKey = keyof z.input<typeof groupSchema>;
export type ReviewSource = z.infer<typeof reviewSourceSchema>;
export type LinkedSource = z.infer<typeof linkedSourceSchema>;
export type TranscriptSource = z.infer<typeof transcriptSourceSchema>;
export type PrCommentSource = z.infer<typeof prCommentSourceSchema>;
export type Source = z.infer<typeof sourceSchema>;
export type ReviewPart = z.infer<typeof reviewPartSchema>;
export type ReviewDocument = z.infer<typeof reviewDocumentSchema>;
/** The on-disk form: hunk refs as strings. */
export type StoredReviewDocument = z.infer<typeof storedDocumentObject>;
export type ReviewGroup = ReviewDocument["groups"][number];
export type Attention = z.infer<typeof attentionSchema>;
export type FocusRange = z.infer<typeof focusSchema>;
export type LineNote = z.infer<typeof noteSchema>;
export type AttentionKind = Attention["kind"];
export type Questions = NonNullable<ReviewGroup["questions"]>;

/** One error per group that still holds the legacy lookFor. */
export const legacyLookForErrors = (doc: ReviewDocument) =>
  doc.groups
    .filter((group) => group.legacyLookFor !== undefined)
    .map(
      (group) =>
        `groups id "${group.id}" has lookFor; write its one judgment call as attention, or drop it`,
    );

export function reviewJsonSchema(): Record<string, unknown> {
  const { $schema, ...rest } = z.toJSONSchema(reviewDocumentObject, {
    override(ctx) {
      if (ctx.jsonSchema.maximum === Number.MAX_SAFE_INTEGER) delete ctx.jsonSchema.maximum;
    },
  }) as Record<string, unknown>;
  return { $schema, $id: SCHEMA_ID, ...rest };
}

export const reviewJsonSchemaText = () => `${JSON.stringify(reviewJsonSchema(), null, 2)}\n`;

export type ParseFailure = { ok: false; errors: string[] };
export type ParseSuccess = { ok: true; document: ReviewDocument };
export type ParseResult = ParseSuccess | ParseFailure;

export type PartialDraftTarget = {
  title?: string;
  summary?: string;
  groups: readonly { id: string; summary?: string; why?: string }[];
};

export type PartialReviewForValidate = { document: ReviewDocument; draft: PartialDraftTarget };
export type ValidateParseResult =
  | ParseSuccess
  | { ok: false; errors: string[]; partial?: PartialReviewForValidate };

const COMMENT_KEYS = new Set(["author", "body", "path", "side", "line"]);

/**
 * Compile-time reminder for `extractPartialGroup`: adding a field to `groupSchema`
 * fails typecheck here until you record whether partial extraction reads it or leaves it
 * to full schema validation.
 */
const _PARTIAL_GROUP_FIELDS: Record<GroupSchemaKey, "extracted" | "schema-only"> = {
  id: "extracted",
  title: "extracted",
  why: "extracted",
  summary: "extracted",
  suggestedOrder: "extracted",
  hunkRefs: "extracted",
  focus: "extracted",
  notes: "extracted",
  fileNotes: "extracted",
  attention: "schema-only",
  questions: "schema-only",
  dependsOn: "schema-only",
  part: "schema-only",
  sources: "schema-only",
};
void _PARTIAL_GROUP_FIELDS;

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

const looseSource = z.object({
  baseRef: z.string().refine((value) => value.trim() !== ""),
  headRef: z.string().refine((value) => value.trim() !== ""),
});

const legacyLookFor = z.array(z.string().refine((value) => value.trim() !== ""));

function parseJson(text: string): { ok: true; value: unknown } | ParseFailure {
  try {
    return { ok: true, value: JSON.parse(text) };
  } catch (error) {
    const suffix = error instanceof Error && error.message ? `: ${error.message}` : "";
    return {
      ok: false,
      errors: [`review document is not valid JSON${suffix}`],
    };
  }
}

function formatIssuePath(path: readonly PropertyKey[]): string {
  let result = "";
  for (const segment of path) {
    if (typeof segment === "number") {
      result += `[${segment}]`;
    } else if (result === "") {
      result = String(segment);
    } else {
      result += `.${String(segment)}`;
    }
  }
  return result;
}

function formatSchemaIssue(issue: z.core.$ZodIssue, input: Record<string, unknown>): string[] {
  const path = issue.path;
  const where = formatIssuePath(path);
  const sourceIndex = path[0] === "sources" && typeof path[1] === "number" ? path[1] : undefined;

  if (issue.code === "unrecognized_keys") {
    const target = where || "document";
    const sourceItem: unknown =
      path.length === 2 && sourceIndex !== undefined && Array.isArray(input.sources)
        ? input.sources[sourceIndex]
        : undefined;
    const sourceKind =
      isRecord(sourceItem) && typeof sourceItem.kind === "string" ? sourceItem.kind : undefined;

    return issue.keys.map((key) => {
      if (sourceKind === "transcript" && key === "url") {
        return `${target}.url must be omitted for transcripts`;
      }
      if (sourceKind && sourceKind !== "pr-comment" && COMMENT_KEYS.has(key)) {
        return `${target}.${key} is only valid on pr-comment sources`;
      }
      return `${target} has unknown field "${key}" (review documents may not store patch text or file contents)`;
    });
  }

  if (
    sourceIndex !== undefined &&
    (issue.code === "invalid_union" || (issue.code === "invalid_type" && path.length === 2))
  ) {
    const item: unknown = Array.isArray(input.sources) ? input.sources[sourceIndex] : undefined;
    if (isRecord(item)) {
      return [`sources[${sourceIndex}].kind must be one of ${SOURCE_KINDS.join(", ")}`];
    }
    return [`sources[${sourceIndex}] must be an object`];
  }

  return [where ? `${where} ${issue.message}` : issue.message];
}

export function parseReviewDocument(input: unknown): ParseResult {
  if (!isRecord(input)) {
    return { ok: false, errors: ["review document must be a JSON object"] };
  }

  const result = reviewDocumentSchema.safeParse(input);
  if (result.success) return { ok: true, document: result.data };

  const errors = result.error.issues.flatMap((issue) => formatSchemaIssue(issue, input));
  return { ok: false, errors };
}

export function parseReviewJson(text: string): ParseResult {
  const json = parseJson(text);
  return json.ok ? parseReviewDocument(json.value) : json;
}

function extractPartialGroup(
  raw: Record<string, unknown>,
  index: number,
): { group: ReviewGroup; draft: { id: string; summary?: string; why?: string } } {
  const id = typeof raw.id === "string" && raw.id.trim() !== "" ? raw.id : `groups[${index}]`;
  const hunkRefs = Array.isArray(raw.hunkRefs)
    ? raw.hunkRefs.flatMap((item) =>
        typeof item === "string" && parseHunkRefString(item) ? [parseStoredHunkRef(item)] : [],
      )
    : [];

  const focusResult = z.array(focusSchema).safeParse(raw.focus);
  const notesResult = z.array(noteSchema).safeParse(raw.notes);
  const fileNotesResult = fileNotesSchema.safeParse(raw.fileNotes);
  const legacyLookForResult = legacyLookFor.safeParse(raw.lookFor);

  const group: ReviewGroup = {
    id,
    title: typeof raw.title === "string" ? raw.title : id,
    summary: typeof raw.summary === "string" ? raw.summary : "",
    suggestedOrder: typeof raw.suggestedOrder === "number" ? raw.suggestedOrder : index,
    hunkRefs,
    ...(focusResult.success ? { focus: focusResult.data } : {}),
    ...(notesResult.success ? { notes: notesResult.data } : {}),
    ...(fileNotesResult.success ? { fileNotes: fileNotesResult.data } : {}),
    ...(legacyLookForResult.success && legacyLookForResult.data.length > 0
      ? { legacyLookFor: legacyLookForResult.data }
      : {}),
  };

  const draft = {
    id,
    ...(typeof raw.summary === "string" ? { summary: raw.summary } : {}),
    ...(typeof raw.why === "string" ? { why: raw.why } : {}),
  };

  return { group, draft };
}

/**
 * Like `parseReviewJson`, but on schema failure also extracts any readable `source`, `groups`,
 * `sources`, and prose fields so `validate` can report schema and live-git errors in one pass.
 */
export function parseReviewJsonForValidate(text: string): ValidateParseResult {
  const json = parseJson(text);
  if (!json.ok) return json;

  const parsed = parseReviewDocument(json.value);
  if (parsed.ok) return parsed;

  const input = json.value;
  if (!isRecord(input) || !Array.isArray(input.groups) || !input.groups.every(isRecord)) {
    return parsed;
  }

  const source = looseSource.safeParse(input.source);
  if (!source.success) return parsed;

  const sources = Array.isArray(input.sources)
    ? input.sources.flatMap((item) => {
        const parsedSource = sourceSchema.safeParse(item);
        return parsedSource.success ? [parsedSource.data] : [];
      })
    : [];

  const groups: ReviewGroup[] = [];
  const draftGroups: { id: string; summary?: string; why?: string }[] = [];
  for (const [index, raw] of input.groups.entries()) {
    const extracted = extractPartialGroup(raw, index);
    groups.push(extracted.group);
    draftGroups.push(extracted.draft);
  }

  return {
    ...parsed,
    partial: {
      document: {
        version: 1,
        size: "small",
        source: source.data,
        title: typeof input.title === "string" ? input.title : "",
        summary: typeof input.summary === "string" ? input.summary : "",
        ...(sources.length > 0 ? { sources } : {}),
        groups,
      },
      draft: {
        ...(typeof input.title === "string" ? { title: input.title } : {}),
        ...(typeof input.summary === "string" ? { summary: input.summary } : {}),
        groups: draftGroups,
      },
    },
  };
}
