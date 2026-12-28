import { apiHref, type ApiResource } from "../api/paths.ts";
import type {
  ApiBlame,
  ApiFile,
  ApiGroupFile,
  ApiHunk,
  ApiHunks,
  ApiReview,
  FileKind,
  FileSide,
} from "../api/types.ts";
import { parseReviewDocument } from "../schema/review.ts";
import type { FileStatus, ReviewDocument } from "../schema/types.ts";

export type { ApiHunk as LiveHunk, ApiGroupFile, FileKind, FileStatus };
export type ReviewMeta = Omit<ApiReview, "document"> & { document: ReviewDocument };
export { shortSha } from "../schema/types.ts";

export class ApiFetchError extends Error {
  readonly status: number;
  /** True when the server returned a structured JSON `{ error }` message. */
  readonly structured: boolean;

  constructor(status: number, message: string, structured: boolean) {
    super(message);
    this.name = "ApiFetchError";
    this.status = status;
    this.structured = structured;
  }
}

export const resourceHref = (resource: ApiResource) =>
  new URL(apiHref(resource), new URL("./", document.baseURI)).href;

declare global {
  interface Window {
    /** Set by index.html. A body reads once, so the first `fetchReview` takes it and clears it. */
    reviewResponse?: Promise<Response>;
  }
}

async function getJson<T>(resource: ApiResource, started?: Promise<Response>): Promise<T> {
  // Revalidate with the host (If-None-Match / 304) so static hosts with max-age serve updated exports.
  const response = await (started ?? fetch(resourceHref(resource), { cache: "no-cache" }));
  const text = await response.text();
  if (!response.ok) {
    try {
      const parsed: unknown = JSON.parse(text);
      if (
        typeof parsed === "object" &&
        parsed !== null &&
        "error" in parsed &&
        typeof parsed.error === "string"
      ) {
        throw new ApiFetchError(response.status, parsed.error, true);
      }
    } catch (error) {
      if (error instanceof ApiFetchError) throw error;
    }
    throw new ApiFetchError(response.status, `HTTP ${response.status}`, false);
  }
  return JSON.parse(text) as T;
}

export async function fetchReview(): Promise<ReviewMeta> {
  const started = window.reviewResponse;
  window.reviewResponse = undefined;
  const review = await getJson<ApiReview>({ kind: "review" }, started);
  const parsed = parseReviewDocument(review.document);
  if (!parsed.ok) {
    throw new Error(`Invalid review document from API: ${parsed.errors[0] ?? "unknown error"}`);
  }
  return { ...review, document: parsed.document };
}

export const fetchHunks = (group: string) => getJson<ApiHunks>({ kind: "hunks", group });
export const fetchPatch = (path: string) => getJson<ApiGroupFile>({ kind: "patch", path });
export const fetchFile = (path: string, side: FileSide) =>
  getJson<ApiFile>({ kind: "file", path, side });
export const fetchBlame = (path: string, side: FileSide) =>
  getJson<ApiBlame>({ kind: "blame", path, side });
