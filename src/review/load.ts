import { mkdir, readFile, writeFile } from "node:fs/promises";
import { dirname, isAbsolute, resolve } from "node:path";
import { formatStoredHunkRef } from "../schema/identity.ts";
import { parseReviewJson } from "../schema/review.ts";
import type { ReviewDocument, StoredReviewDocument } from "../schema/types.ts";

/** PowerShell 5.1 writes UTF-8 with a BOM, and its `>` writes UTF-16LE. TextDecoder drops the BOM. */
export async function readDocumentText(dataPath: string): Promise<string> {
  const bytes = await readFile(dataPath);
  const encoding = bytes[0] === 0xff && bytes[1] === 0xfe ? "utf-16le" : "utf-8";
  return new TextDecoder(encoding).decode(bytes);
}

export const formatParseErrors = (errors: readonly string[]) =>
  `invalid review document:\n${errors.map((error) => `  - ${error}`).join("\n")}`;

export async function loadDocument(dataPath: string): Promise<ReviewDocument> {
  const parsed = parseReviewJson(await readDocumentText(dataPath));
  if (!parsed.ok) throw new Error(formatParseErrors(parsed.errors));
  return parsed.document;
}

export function resolveCliPath(value: string | undefined, cwd: string, flag: string): string {
  if (value === undefined) throw new Error(`missing ${flag}`);
  return isAbsolute(value) ? value : resolve(cwd, value);
}

export const resolveDataPath = (data: string | undefined, cwd: string) =>
  resolveCliPath(data, cwd, "--data <review.json>");

/** Legacy group lookFor stays, so a later refresh can still name the groups to convert. */
export const storedDocument = (doc: ReviewDocument): StoredReviewDocument => ({
  ...doc,
  groups: doc.groups.map(({ legacyLookFor, ...group }) => ({
    ...group,
    ...(legacyLookFor ? { lookFor: legacyLookFor } : {}),
    hunkRefs: group.hunkRefs.map(formatStoredHunkRef),
  })),
});

/** The on-disk form, two-space indent. */
export const reviewFileBody = (doc: ReviewDocument) =>
  `${JSON.stringify(storedDocument(doc), null, 2)}\n`;

export async function writeDocument(dataPath: string, doc: ReviewDocument): Promise<void> {
  await mkdir(dirname(dataPath), { recursive: true });
  await writeFile(dataPath, reviewFileBody(doc));
}
