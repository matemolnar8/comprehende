import type { ExpectMatcherState, MatcherReturnType } from "@playwright/test";

declare const POSITIVE_ONLY_MATCHER: unique symbol;

/**
 * Branded return type for custom matchers that do not support `.not`.
 *
 * `e2e/expect.ts` infers every matcher returning this brand and strips it from `.not`,
 * `.soft(...).not`, `.resolves.not`, `.rejects.not`, and `.poll(...).not` at compile time
 * so invalid negations fail `tsc` instead of flaking or stalling for 30s at runtime.
 */
export type PositiveOnlyMatcherResult = MatcherReturnType & {
  readonly [POSITIVE_ONLY_MATCHER]: true;
};

type InnerMatcherResult = Omit<MatcherReturnType, "message"> & {
  message?: (() => string) | string;
};

type MatcherErrorWithResult = Error & {
  matcherResult?: InnerMatcherResult;
};

function matcherFailure(name: string, error: unknown, pass: boolean): MatcherReturnType {
  if (error instanceof Error) {
    const inner = (error as MatcherErrorWithResult).matcherResult;
    if (inner !== undefined) {
      const innerMessage =
        typeof inner.message === "function" ? inner.message() : (inner.message ?? error.message);
      return {
        ...inner,
        pass,
        message: () => `${name} failed:\n${innerMessage}`,
      };
    }
    return {
      pass,
      message: () => `${name} failed:\n${error.message}`,
    };
  }
  return {
    pass,
    message: () => `${name} failed:\n${String(error)}`,
  };
}

/**
 * Runs a positive-only multi-assertion matcher, forwarding `state.timeout` and failing loudly
 * at runtime if `.not` is somehow bypassed via a type cast.
 */
export async function runExpectation(
  state: ExpectMatcherState,
  name: string,
  check: (timeout: number | undefined) => Promise<void>,
): Promise<PositiveOnlyMatcherResult> {
  if (state.isNot) {
    throw new Error(
      `${name} does not support .not — assert the target positive state or add an explicit negativeCheck with runReversibleExpectation.`,
    );
  }
  try {
    await check(state.timeout);
    return {
      pass: true,
      message: () => `${name} passed unexpectedly`,
    } as PositiveOnlyMatcherResult;
  } catch (error) {
    return matcherFailure(name, error, false) as PositiveOnlyMatcherResult;
  }
}

/**
 * Runs a reversible matcher with explicit positive and negative checks so both `expect(x).to...()`
 * and `expect(x).not.to...()` auto-retry the exact right DOM condition.
 */
export async function runReversibleExpectation(
  state: ExpectMatcherState,
  name: string,
  checks: {
    positive: (timeout: number | undefined) => Promise<void>;
    negative: (timeout: number | undefined) => Promise<void>;
  },
): Promise<MatcherReturnType> {
  if (state.isNot) {
    try {
      await checks.negative(state.timeout);
      // Playwright inverts `pass` when `state.isNot` is true: `pass: false` means `.not` passed.
      return {
        pass: false,
        message: () => `not.${name} passed`,
      };
    } catch (error) {
      // Returning `pass: true` under `state.isNot` fails the `.not` expectation with our detail.
      return matcherFailure(`not.${name}`, error, true);
    }
  }
  try {
    await checks.positive(state.timeout);
    return {
      pass: true,
      message: () => `${name} passed unexpectedly`,
    };
  } catch (error) {
    return matcherFailure(name, error, false);
  }
}
