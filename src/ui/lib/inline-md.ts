export const INLINE_MD_ELEMENTS = ["code", "em", "strong", "a"] as const;

export function flattenInline(source: string): string {
  return source.replace(/\s+/g, " ").trim();
}

/** Splits code after each `/` and `.`, the only places a long token may break. Joining the parts gives the input back. */
export function codeBreakParts(code: string): string[] {
  return code.split(/(?<=[/.])/);
}

const HYPHENATED_WORD = /([\p{L}\p{N}]+(?:-[\p{L}\p{N}]+)+)/u;

/** Splits text so each hyphenated word ("page-object", "e2e-test") is its own run. Joining the runs gives the input back. */
export function hyphenRuns(text: string) {
  // The capture group keeps each match in the split output, at the odd indexes.
  return text
    .split(HYPHENATED_WORD)
    .flatMap((part, index) => (part === "" ? [] : [{ text: part, hyphenated: index % 2 === 1 }]));
}
