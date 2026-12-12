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
  WINDOWS_RESERVED_GROUP_ID_PATTERN,
} from "./types.ts";

const SCHEMA_ID = "https://github.com/matemolnar8/comprehende/src/schema/review.schema.json";

function objectError(iss: { code?: string }): string | undefined {
  return iss.code === "invalid_type" ? "must be an object" : undefined;
}

function nonemptyString(description?: string) {
  const schema = z
    .string({ error: () => "must be a string" })
    .min(1, { error: "must be a non-empty string" })
    .refine((value) => value.trim() !== "", { error: "must be a non-empty string" });
  return description === undefined ? schema : schema.meta({ description });
}

function anyString(description?: string) {
  const schema = z.string({ error: () => "must be a string" });
  return description === undefined ? schema : schema.meta({ description });
}

function stringList(description?: string) {
  const schema = z.array(nonemptyString(), { error: "must be an array of strings" });
  return description === undefined ? schema.optional() : schema.optional().meta({ description });
}

function addIssue(
  ctx: z.core.ParsePayload<unknown>,
  message: string,
  path: PropertyKey[] = [],
): void {
  ctx.issues.push({
    code: "custom",
    message,
    path,
    input: ctx.value,
  });
}

const hunkRefStringSchema = nonemptyString(
  "A git path (every live hunk of that file), a directory ending in / (every live hunk under it), or path@oldStart+newStart. A rename is old -> new@oldStart+newStart.",
).check((ctx) => {
  if (parseHunkRefString(ctx.value) === undefined) {
    addIssue(ctx, "must be a path, dir/, or path@oldStart+newStart");
  }
});

const reviewSourceSchema = z.strictObject(
  {
    baseRef: nonemptyString(),
    headRef: nonemptyString(),
    range: nonemptyString().optional(),
    baseSha: nonemptyString(
      "Commit baseRef resolved to when this document was written. refresh diffs from it.",
    ).optional(),
    headSha: nonemptyString(
      "Commit headRef resolved to when this document was written. refresh diffs from it.",
    ).optional(),
  },
  { error: objectError },
);

const baseSourceFields = {
  id: nonemptyString(),
  label: nonemptyString(
    "Short name shown in the UI. Examples: #24, alice on PR #32, Cursor session · Aug 12.",
  ),
  title: nonemptyString().optional(),
  gist: nonemptyString(
    "A short phrase, written by the skill, saying why this source matters. Omit when title says it.",
  ).optional(),
  part: nonemptyString(
    "Short name of the independent story this source belongs to. Same name as the groups in that story.",
  ).optional(),
};

const linkedSourceSchema = z.strictObject(
  {
    ...baseSourceFields,
    kind: z.enum(["ticket", "pr", "commit"]),
    url: nonemptyString("Omit for transcripts.").optional(),
  },
  { error: objectError },
);

const transcriptSourceSchema = z.strictObject(
  {
    ...baseSourceFields,
    kind: z.literal("transcript"),
  },
  { error: objectError },
);

export const SOURCE_KINDS = ["ticket", "pr", "pr-comment", "commit", "transcript"] as const;

const prCommentSourceSchema = z
  .strictObject(
    {
      ...baseSourceFields,
      kind: z.literal("pr-comment"),
      url: nonemptyString("Omit for transcripts.").optional(),
      author: z
        .string({
          error: (iss) =>
            iss.input === undefined ? "is required on pr-comment sources" : "must be a string",
        })
        .min(1, { error: "must be a non-empty string" })
        .refine((value) => value.trim() !== "", { error: "must be a non-empty string" })
        .meta({ description: "pr-comment only." }),
      body: z
        .string({
          error: (iss) =>
            iss.input === undefined ? "is required on pr-comment sources" : "must be a string",
        })
        .meta({ description: "pr-comment only. The comment, faithful." }),
      path: nonemptyString(
        "pr-comment only. Git path. With side and line, pins the comment to live git.",
      ).optional(),
      side: z
        .enum(["old", "new"], { error: "must be old or new" })
        .meta({
          description:
            "pr-comment only. Uses the old and new sides of the diff, not the names a forge gives them.",
        })
        .optional(),
      line: z
        .int({ error: "must be a positive integer" })
        .min(1, { error: "must be a positive integer" })
        .meta({ description: "pr-comment only. 1-based line on that side." })
        .optional(),
    },
    { error: objectError },
  )
  .check((ctx) => {
    const { path, side, line } = ctx.value;
    const pinCount = [path, side, line].filter((item) => item !== undefined).length;
    if (pinCount > 0 && pinCount !== 3) {
      addIssue(ctx, "line pin needs path, side, and line together");
    }
  });

export const sourceSchema = z
  .discriminatedUnion("kind", [linkedSourceSchema, transcriptSourceSchema, prCommentSourceSchema])
  .meta({ id: "source" });

const attentionSchema = z.strictObject(
  {
    kind: z
      .enum(ATTENTION_KINDS, { error: () => `must be one of ${ATTENTION_KINDS.join(", ")}` })
      .meta({
        description:
          "contract: a compatibility or API promise. tradeoff: a cost accepted for a gain. product: a product or scope call. risk: a risk accepted.",
      }),
    note: nonemptyString(
      "What the code at head does, where it matters, and the decision the reviewer makes.",
    ),
  },
  { error: objectError },
);

const questionsError = `must be an array of at most ${QUESTIONS_MAX} non-empty strings`;

const questionsSchema = z
  .array(nonemptyString(), { error: questionsError })
  .max(QUESTIONS_MAX, { error: questionsError })
  .optional()
  .meta({
    description: `At most ${QUESTIONS_MAX} questions that ask why the change is this way, where the code and the sources leave the reason open. When a source answers one, the answer goes in why.`,
  });

function lineNumber(description: string) {
  return z
    .int({ error: "must be a positive integer" })
    .min(1, { error: "must be a positive integer" })
    .meta({ description });
}

const lineSideSchema = z
  .enum(["old", "new"], { error: "must be old or new" })
  .meta({ description: "old: a line of the base file. new: a line of the head file." });

const focusShape = z.strictObject(
  {
    path: nonemptyString("Git path of a file this group covers."),
    side: lineSideSchema,
    start: lineNumber("First line, 1-based, on that side."),
    end: lineNumber(`Last line, inclusive. At most ${FOCUS_MAX_LINES} lines from start.`),
    caption: nonemptyString("One sentence: what these lines show."),
  },
  { error: objectError },
);

export const focusSchema = focusShape.check((ctx) => {
  const { start, end } = ctx.value;
  if (end < start) {
    addIssue(ctx, "must not be before start", ["end"]);
  } else if (end - start + 1 > FOCUS_MAX_LINES) {
    addIssue(ctx, `range spans ${end - start + 1} lines; at most ${FOCUS_MAX_LINES}`, ["end"]);
  }
});

export const noteSchema = z.strictObject(
  {
    path: nonemptyString("Git path of a file this group covers."),
    side: lineSideSchema,
    line: lineNumber("1-based line on that side, inside a hunk this group covers."),
    body: nonemptyString("What the code alone does not say about this line."),
  },
  { error: objectError },
);

const groupIdSchema = z
  .string({ error: () => "must be a string" })
  .regex(GROUP_ID_PATTERN, {
    error: "must be a lowercase slug of letters, digits, and hyphens (for example, auth-fix)",
  })
  .refine((value) => !WINDOWS_RESERVED_GROUP_ID_PATTERN.test(value), {
    error:
      "must not be a Windows reserved device name (con, prn, aux, nul, com1-9, lpt1-9); use a descriptive lowercase slug",
  })
  .meta({
    description:
      "Lowercase slug of letters, digits, and hyphens (for example, auth-fix). Windows reserved device names are not allowed.",
  });

export const fileNotesSchema = z.record(nonemptyString(), nonemptyString(), {
  error: "must be an object of strings",
});

const groupSchema = z.strictObject(
  {
    id: groupIdSchema,
    title: nonemptyString(),
    why: nonemptyString(
      "Why this group exists, when a source states a reason the document why and this summary do not.",
    ).optional(),
    summary: anyString("One easy sentence: what this group does and how its hunks relate."),
    attention: attentionSchema.optional().meta({
      description: "The one judgment call a reviewer makes in this group. Most groups have none.",
    }),
    questions: questionsSchema,
    focus: z
      .array(focusSchema, { error: "must be an array" })
      .optional()
      .meta({
        description: `Ranges the UI opens a hunk to. Each sits inside one live hunk of this group and spans at most ${FOCUS_MAX_LINES} lines. The whole hunk is one click away.`,
      }),
    notes: z
      .array(noteSchema, { error: "must be an array" })
      .max(NOTES_MAX, { error: `must hold at most ${NOTES_MAX} notes` })
      .optional()
      .meta({ description: "Line-anchored notes the UI letters A, B, C." }),
    fileNotes: fileNotesSchema.optional().meta({
      description:
        "Keyed by the git path of a file this group covers: what changed in that file, past what the summary says. One per file in a group of two or more.",
    }),
    dependsOn: stringList("Ids of earlier groups this one depends on. Same story only."),
    part: nonemptyString(
      "Short name of the independent story this group belongs to. Same name = same story. Different names could have been separate PRs.",
    ).optional(),
    sources: stringList(
      "Ids of document sources this group names, even when the prose does not cite them inline.",
    ),
    suggestedOrder: z
      .number({ error: "must be a finite number" })
      .finite({ error: "must be a finite number" }),
    hunkRefs: z.array(hunkRefStringSchema, { error: "must be an array" }).meta({
      description:
        "A path string covers every live hunk of that file. path@oldStart+newStart is one hunk. old -> new@oldStart+newStart is a renamed hunk.",
    }),
  },
  { error: objectError },
);

const reviewPartSchema = z.strictObject(
  {
    name: nonemptyString("Short name of the independent story. Same string as group part."),
    summary: nonemptyString("One sentence: what this independent story is."),
  },
  { error: objectError },
);

const reviewDocumentObject = z
  .strictObject(
    {
      version: z.literal(1, { error: "must be 1" }),
      size: z
        .enum(REVIEW_SIZES, { error: () => `must be one of ${REVIEW_SIZES.join(", ")}` })
        .meta({
          description: "Human review burden of this change.",
        }),
      source: reviewSourceSchema,
      previous: nonemptyString(
        "File name of the review this one was refreshed from, in the same directory. refresh writes it; the UI compares the two.",
      ).optional(),
      title: nonemptyString(
        "Short name of the whole change. Prefer a user-created title when it names this change.",
      ),
      summary: nonemptyString("Short what of the whole change. Name the stories."),
      why: nonemptyString(
        "Generated why for the whole change, from tickets, issues, a request description, or a transcript. Cite sources with [text](source:id).",
      ).optional(),
      sources: z.array(sourceSchema, { error: "must be an array" }).optional().meta({
        description:
          "Locators the skill read to write its prose. Ticket bodies, PR descriptions, and transcript text stay out. PR comment body is copied.",
      }),
      lookFor: stringList(
        "Source verdicts: a source item done differently, not done, or not true at head, manual steps a source says the change needs, and instructions a source gives a reviewer. Cite the source.",
      ),
      parts: z.array(reviewPartSchema, { error: "must be an array" }).optional().meta({
        description:
          "One entry per independent story when groups use part. name matches group part. summary is that story's one-sentence what.",
      }),
      groups: z.array(groupSchema, { error: "must be an array" }),
    },
    { error: objectError },
  )
  .meta({
    title: "Comprehende ReviewDocument",
    description: "Interpretation only: title, groups, summaries, and hunk pointers.",
  });

// Older documents hold group findings in lookFor. Load them; validate asks for attention instead.
const legacyGroupSchema = groupSchema.extend({ lookFor: stringList() });

/** What a document may hold on disk and in api/review.json: legacy group lookFor round-trips. */
const storedDocumentObject = reviewDocumentObject.extend({
  groups: z.array(legacyGroupSchema, { error: "must be an array" }),
});

export const reviewDocumentSchema = storedDocumentObject
  .check(documentRules)
  .transform((document) => ({
    ...document,
    groups: document.groups.map(({ lookFor, ...group }) => ({
      ...group,
      ...(lookFor === undefined || lookFor.length === 0 ? {} : { legacyLookFor: lookFor }),
      hunkRefs: group.hunkRefs.map(parseStoredHunkRef),
    })),
  }));

function documentRules(ctx: z.core.ParsePayload<z.infer<typeof storedDocumentObject>>): void {
  const document = ctx.value;
  const sources = document.sources;
  collectDuplicateIds(
    ctx,
    (sources ?? []).map((item) => item.id),
    "source",
  );
  collectDuplicateIds(
    ctx,
    document.groups.map((group) => group.id),
    "group",
  );
  const knownGroups = new Set(document.groups.map((group) => group.id));
  const knownSources = new Set((sources ?? []).map((source) => source.id));
  const partById = new Map(document.groups.map((group) => [group.id, group.part]));
  for (const group of document.groups) {
    for (const dep of group.dependsOn ?? []) {
      if (dep === group.id) {
        addIssue(ctx, `groups id "${group.id}" depends on itself`);
      } else if (!knownGroups.has(dep)) {
        addIssue(ctx, `groups id "${group.id}" dependsOn unknown group "${dep}"`);
      } else if (partById.get(dep) !== group.part) {
        addIssue(
          ctx,
          `groups id "${group.id}" dependsOn "${dep}" across parts (${partName(group.part)} vs ${partName(partById.get(dep))})`,
        );
      }
    }
    const seen = new Set<string>();
    for (const sourceId of group.sources ?? []) {
      if (seen.has(sourceId)) {
        addIssue(ctx, `groups id "${group.id}" lists source "${sourceId}" twice`);
      }
      seen.add(sourceId);
      if (!knownSources.has(sourceId)) {
        addIssue(ctx, `groups id "${group.id}" sources unknown id "${sourceId}"`);
      }
    }
  }
  collectDependsOnCycles(ctx, document.groups);
  for (const error of sourceCitationErrors({
    ...document,
    sources,
    groups: document.groups.map(({ lookFor: _lookFor, ...group }) => ({
      ...group,
      hunkRefs: group.hunkRefs.map(parseStoredHunkRef),
    })),
  })) {
    addIssue(ctx, error);
  }
  collectPartNameErrors(ctx, document);
}

function collectDependsOnCycles(
  ctx: z.core.ParsePayload<z.infer<typeof storedDocumentObject>>,
  groups: readonly z.infer<typeof legacyGroupSchema>[],
): void {
  const depsById = new Map<string, readonly string[]>();
  for (const group of groups) {
    if (!depsById.has(group.id)) {
      depsById.set(group.id, group.dependsOn ?? []);
    }
  }
  const state = new Map<string, "visiting" | "done">();
  const reported = new Set<string>();
  for (const start of depsById.keys()) {
    if (state.has(start)) {
      continue;
    }
    const frames: { id: string; next: number }[] = [{ id: start, next: 0 }];
    const path: string[] = [start];
    state.set(start, "visiting");
    while (frames.length > 0) {
      const top = frames[frames.length - 1]!;
      const deps = depsById.get(top.id) ?? [];
      if (top.next >= deps.length) {
        frames.pop();
        path.pop();
        state.set(top.id, "done");
        continue;
      }
      const dep = deps[top.next++]!;
      if (dep === top.id || !depsById.has(dep)) {
        continue;
      }
      const depState = state.get(dep);
      if (depState === "visiting") {
        const at = path.indexOf(dep);
        const cycle = [...path.slice(at), dep];
        const key = [...new Set(cycle)].sort().join("\0");
        if (!reported.has(key)) {
          reported.add(key);
          addIssue(ctx, `groups id "${dep}" dependsOn cycle: ${cycle.join(" -> ")}`);
        }
        continue;
      }
      if (depState === undefined) {
        state.set(dep, "visiting");
        path.push(dep);
        frames.push({ id: dep, next: 0 });
      }
    }
  }
}

function collectPartNameErrors(
  ctx: z.core.ParsePayload<z.infer<typeof storedDocumentObject>>,
  document: z.infer<typeof storedDocumentObject>,
): void {
  const used = new Set<string>();
  for (const group of document.groups) {
    if (group.part !== undefined) {
      used.add(group.part);
    }
  }
  const listed = document.parts ?? [];
  const listedNames = new Set<string>();
  for (const item of listed) {
    if (listedNames.has(item.name)) {
      addIssue(ctx, `duplicate parts name "${item.name}"`);
    }
    listedNames.add(item.name);
  }
  for (const name of used) {
    if (!listedNames.has(name)) {
      addIssue(ctx, `part "${name}" has no matching parts[] entry`);
    }
  }
  for (const item of listed) {
    if (!used.has(item.name)) {
      addIssue(ctx, `parts name "${item.name}" is not used by any group`);
    }
  }
}

function partName(part: string | undefined): string {
  return part === undefined ? "no part" : `"${part}"`;
}

function collectDuplicateIds(
  ctx: z.core.ParsePayload<unknown>,
  ids: string[],
  kind: "source" | "group",
): void {
  const seen = new Set<string>();
  for (const id of ids) {
    if (seen.has(id)) {
      addIssue(ctx, `duplicate ${kind} id "${id}"`);
    }
    seen.add(id);
  }
}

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
export function legacyLookForErrors(document: ReviewDocument): string[] {
  return document.groups
    .filter((group) => group.legacyLookFor !== undefined)
    .map(
      (group) =>
        `groups id "${group.id}" has lookFor; write its one judgment call as attention, or drop it`,
    );
}

export function reviewJsonSchema(): Record<string, unknown> {
  const schema = z.toJSONSchema(reviewDocumentObject, {
    override(ctx) {
      if (ctx.jsonSchema.maximum === Number.MAX_SAFE_INTEGER) {
        delete ctx.jsonSchema.maximum;
      }
    },
  }) as Record<string, unknown>;
  const { $schema, ...rest } = schema;
  return {
    $schema,
    $id: SCHEMA_ID,
    ...rest,
  };
}

export function reviewJsonSchemaText(): string {
  return `${JSON.stringify(reviewJsonSchema(), null, 2)}\n`;
}
