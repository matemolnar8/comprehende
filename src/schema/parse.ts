import * as z from "zod";
import { parseHunkRefString, parseStoredHunkRef, type ReviewHunkRef } from "./identity.ts";
import {
  fileNotesSchema,
  focusSchema,
  noteSchema,
  reviewDocumentSchema,
  sourceSchema,
  type GroupSchemaKey,
  type ReviewDocument,
  type ReviewGroup,
  type Source,
} from "./review.ts";
import { SOURCE_KINDS } from "./types.ts";

export type ParseFailure = {
  ok: false;
  errors: string[];
};

export type ParseSuccess = {
  ok: true;
  document: ReviewDocument;
};

export type ParseResult = ParseSuccess | ParseFailure;

export type PartialDraftTarget = {
  title?: string;
  summary?: string;
  groups: readonly {
    id: string;
    summary?: string;
    why?: string;
  }[];
};

export type PartialReviewForValidate = {
  document: ReviewDocument;
  draft: PartialDraftTarget;
};

export type ValidateParseResult =
  | ParseSuccess
  | {
      ok: false;
      errors: string[];
      partial?: PartialReviewForValidate;
    };

const UNKNOWN_FIELD_NOTE = "review documents may not store patch text or file contents";
const COMMENT_ONLY_KEYS = new Set(["author", "body", "path", "side", "line"]);

/**
 * Compile-time reminder for `extractPartialReview`: adding a field to `groupSchema` in `review.ts`
 * fails typecheck here until you record whether `extractPartialReview` extracts it or leaves it
 * to full schema validation.
 */
const _PARTIAL_GROUP_FIELDS = {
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
} as const satisfies Record<GroupSchemaKey, "extracted" | "schema-only">;
void _PARTIAL_GROUP_FIELDS;

const looseSourceSchema = z.object({
  baseRef: z.string().refine((value) => value.trim() !== ""),
  headRef: z.string().refine((value) => value.trim() !== ""),
});
const focusListSchema = z.array(focusSchema);
const noteListSchema = z.array(noteSchema);
const legacyLookForSchema = z.array(z.string().refine((value) => value.trim() !== ""));

export function parseReviewDocument(input: unknown): ParseResult {
  if (!isRecord(input)) {
    return { ok: false, errors: ["review document must be a JSON object"] };
  }
  const result = reviewDocumentSchema.safeParse(input);
  if (result.success) {
    return { ok: true, document: result.data };
  }
  return { ok: false, errors: formatZodIssues(result.error, input) };
}

export function parseReviewJson(text: string): ParseResult {
  const json = parseJsonText(text);
  if (!json.ok) {
    return json;
  }
  return parseReviewDocument(json.value);
}

/**
 * Like `parseReviewJson`, but on schema failure also extracts any readable `source`, `groups`,
 * `sources`, and prose fields so `validate` can report schema and live-git errors in one pass.
 */
export function parseReviewJsonForValidate(text: string): ValidateParseResult {
  const json = parseJsonText(text);
  if (!json.ok) {
    return json;
  }
  const parsed = parseReviewDocument(json.value);
  if (parsed.ok) {
    return parsed;
  }
  const partial = extractPartialReview(json.value);
  return partial === undefined ? parsed : { ...parsed, partial };
}

function parseJsonText(text: string): { ok: true; value: unknown } | ParseFailure {
  try {
    return { ok: true, value: JSON.parse(text) };
  } catch (error) {
    const detail = error instanceof Error && error.message !== "" ? `: ${error.message}` : "";
    return { ok: false, errors: [`review document is not valid JSON${detail}`] };
  }
}

/**
 * Extracts fields read by live-git and draft checks (`source`, `sources`, `title`, `summary`,
 * and each group's `id`, `summary`, `why`, `hunkRefs`, `focus`, `notes`, `fileNotes`, `lookFor`).
 * Keep in sync with `groupSchema` in `review.ts` when adding new live-checked fields.
 */
function extractPartialReview(input: unknown): PartialReviewForValidate | undefined {
  if (!isRecord(input)) {
    return undefined;
  }
  const sourceResult = looseSourceSchema.safeParse(input.source);
  if (!sourceResult.success) {
    return undefined;
  }
  if (!Array.isArray(input.groups) || !input.groups.every(isRecord)) {
    return undefined;
  }
  const sources: Source[] = [];
  if (Array.isArray(input.sources)) {
    for (const item of input.sources) {
      const parsed = sourceSchema.safeParse(item);
      if (parsed.success) {
        sources.push(parsed.data);
      }
    }
  }
  const groups: ReviewGroup[] = [];
  const draftGroups: { id: string; summary?: string; why?: string }[] = [];
  for (const [index, rawGroup] of input.groups.entries()) {
    const id =
      typeof rawGroup.id === "string" && rawGroup.id.trim() !== ""
        ? rawGroup.id
        : `groups[${index}]`;
    const hunkRefs: ReviewHunkRef[] = [];
    if (Array.isArray(rawGroup.hunkRefs)) {
      for (const item of rawGroup.hunkRefs) {
        if (typeof item === "string" && parseHunkRefString(item) !== undefined) {
          hunkRefs.push(parseStoredHunkRef(item));
        }
      }
    }
    const parsedFocus = focusListSchema.safeParse(rawGroup.focus);
    const parsedNotes = noteListSchema.safeParse(rawGroup.notes);
    const parsedFileNotes = fileNotesSchema.safeParse(rawGroup.fileNotes);
    const parsedLegacyLookFor = legacyLookForSchema.safeParse(rawGroup.lookFor);
    groups.push({
      id,
      title: typeof rawGroup.title === "string" ? rawGroup.title : id,
      summary: typeof rawGroup.summary === "string" ? rawGroup.summary : "",
      suggestedOrder: typeof rawGroup.suggestedOrder === "number" ? rawGroup.suggestedOrder : index,
      hunkRefs,
      ...(parsedFocus.success ? { focus: parsedFocus.data } : {}),
      ...(parsedNotes.success ? { notes: parsedNotes.data } : {}),
      ...(parsedFileNotes.success ? { fileNotes: parsedFileNotes.data } : {}),
      ...(parsedLegacyLookFor.success && parsedLegacyLookFor.data.length > 0
        ? { legacyLookFor: parsedLegacyLookFor.data }
        : {}),
    });
    draftGroups.push({
      id,
      ...(typeof rawGroup.summary === "string" ? { summary: rawGroup.summary } : {}),
      ...(typeof rawGroup.why === "string" ? { why: rawGroup.why } : {}),
    });
  }
  const document: ReviewDocument = {
    version: 1,
    size: "small",
    source: sourceResult.data,
    title: typeof input.title === "string" ? input.title : "",
    summary: typeof input.summary === "string" ? input.summary : "",
    ...(sources.length > 0 ? { sources } : {}),
    groups,
  };
  const draft: PartialDraftTarget = {
    ...(typeof input.title === "string" ? { title: input.title } : {}),
    ...(typeof input.summary === "string" ? { summary: input.summary } : {}),
    groups: draftGroups,
  };
  return { document, draft };
}

function formatZodIssues(error: z.ZodError, root: Record<string, unknown>): string[] {
  return collectIssues(error.issues, [], root);
}

function sourceKindAt(root: Record<string, unknown>, path: PropertyKey[]): string | undefined {
  if (path.length !== 2 || path[0] !== "sources" || typeof path[1] !== "number") {
    return undefined;
  }
  const list = root.sources;
  if (!Array.isArray(list)) {
    return undefined;
  }
  const item: unknown = list[path[1]];
  return isRecord(item) && typeof item.kind === "string" ? item.kind : undefined;
}

function collectIssues(
  issues: readonly z.core.$ZodIssue[],
  prefix: PropertyKey[],
  root: Record<string, unknown>,
): string[] {
  const errors: string[] = [];
  for (const issue of issues) {
    const path = [...prefix, ...issue.path];
    if (issue.code === "unrecognized_keys") {
      const where = formatPath(path) || "document";
      const sourceKind = sourceKindAt(root, path);
      for (const key of issue.keys) {
        if (sourceKind === "transcript" && key === "url") {
          errors.push(`${where}.url must be omitted for transcripts`);
        } else if (
          sourceKind !== undefined &&
          sourceKind !== "pr-comment" &&
          COMMENT_ONLY_KEYS.has(key)
        ) {
          errors.push(`${where}.${key} is only valid on pr-comment sources`);
        } else {
          errors.push(`${where} has unknown field "${key}" (${UNKNOWN_FIELD_NOTE})`);
        }
      }
      continue;
    }
    if (
      (issue.code === "invalid_union" || (issue.code === "invalid_type" && path.length === 2)) &&
      path[0] === "sources" &&
      typeof path[1] === "number"
    ) {
      const list = root.sources;
      const item: unknown = Array.isArray(list) ? list[path[1]] : undefined;
      const itemWhere = formatPath(path.slice(0, 2));
      if (!isRecord(item)) {
        errors.push(`${itemWhere} must be an object`);
      } else {
        errors.push(`${itemWhere}.kind must be one of ${SOURCE_KINDS.join(", ")}`);
      }
      continue;
    }
    const where = formatPath(path);
    errors.push(where === "" ? issue.message : `${where} ${issue.message}`);
  }
  return errors;
}

function formatPath(path: PropertyKey[]): string {
  let out = "";
  for (const part of path) {
    if (typeof part === "number") {
      out += `[${part}]`;
    } else if (out === "") {
      out = String(part);
    } else {
      out += `.${String(part)}`;
    }
  }
  return out;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}
