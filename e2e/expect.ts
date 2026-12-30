import { mergeExpects, type Expect } from "@playwright/test";
import { commentsExpect } from "./matchers/comments.matchers.ts";
import { diffExpect } from "./matchers/diff.matchers.ts";
import { reviewExpect } from "./matchers/review.matchers.ts";
import type { PositiveOnlyMatcherResult } from "./matchers/runner.ts";

const mergedExpect = mergeExpects(reviewExpect, diffExpect, commentsExpect);

type MergedMatchers = typeof mergedExpect extends Expect<infer M> ? M : never;

type PositiveOnlyMatcherName = {
  [K in keyof MergedMatchers]: MergedMatchers[K] extends (
    ...args: never[]
  ) => Promise<PositiveOnlyMatcherResult> | PositiveOnlyMatcherResult
    ? K
    : never;
}[keyof MergedMatchers];

type StripPositiveOnly<M, Strip extends PropertyKey> = M extends {
  not: infer N;
  resolves: infer Res;
  rejects: infer Rej;
}
  ? Omit<M, "not" | "resolves" | "rejects"> & {
      not: Omit<N, Strip | "not" | "resolves" | "rejects">;
      resolves: StripPositiveOnly<Res, Strip>;
      rejects: StripPositiveOnly<Rej, Strip>;
    }
  : M;

type StripPollPositiveOnly<M, Strip extends PropertyKey> = M extends { not: infer N }
  ? Omit<M, "not"> & { not: Omit<N, Strip | "not"> }
  : M;

// Type-only inference helpers: preserve Playwright's exact internal `MakeMatchers` / `PollMatchers`
// narrowing for every `T` without duplicating Playwright's type definitions or adding runtime cost.
declare function stripMatchers<M>(matchers: M): StripPositiveOnly<M, PositiveOnlyMatcherName>;
declare function stripPollMatchers<M>(
  matchers: M,
): StripPollPositiveOnly<M, PositiveOnlyMatcherName>;

function _typedExpectCall<T = unknown>(
  actual: T,
  messageOrOptions?: string | { message?: string },
) {
  return stripMatchers(mergedExpect(actual, messageOrOptions));
}

function _typedPollCall<T = unknown>(
  actual: () => T | Promise<T>,
  messageOrOptions?: string | { message?: string; timeout?: number; intervals?: number[] },
) {
  return stripPollMatchers(mergedExpect.poll(actual, messageOrOptions));
}

export type ComprehendeExpect = typeof _typedExpectCall &
  Omit<typeof mergedExpect, "soft" | "poll" | "configure" | "extend"> & {
    soft: ComprehendeExpect;
    poll: typeof _typedPollCall;
    configure: (configuration: {
      message?: string;
      timeout?: number;
      soft?: boolean;
    }) => ComprehendeExpect;
  };

/**
 * Custom Playwright `expect` merged with Comprehende's page/component matchers.
 * Positive-only matchers (returning `PositiveOnlyMatcherResult`) are removed from `.not`
 * at compile time while reversible matchers and built-in Playwright matchers remain available.
 */
export const expect: ComprehendeExpect = mergedExpect as unknown as ComprehendeExpect;
