import { converter, parse as parseColor, wcagContrast, wcagLuminance } from "culori";
import * as z from "zod";

/** The UI colour variables a theme may set. Each one is a `--<token>` in `src/ui/styles.css`, in light and dark. */
export const THEME_TOKENS = [
  "background",
  "foreground",
  "card",
  "card-foreground",
  "popover",
  "popover-foreground",
  "primary",
  "primary-foreground",
  "secondary",
  "secondary-foreground",
  "muted",
  "muted-foreground",
  "accent",
  "accent-foreground",
  "destructive",
  "border",
  "input",
  "ring",
  "add",
  "del",
  "warn",
  "moved",
  "strand-0",
  "strand-1",
  "strand-2",
  "strand-3",
  "strand-4",
  "strand-5",
  "diff-canvas",
  "diff-fg",
  "diff-add-line",
  "diff-add-num",
  "diff-add-word",
  "diff-del-line",
  "diff-del-num",
  "diff-del-word",
  "diff-hunk",
  "diff-hover",
] as const;

export type ThemeToken = (typeof THEME_TOKENS)[number];

const COLOR_ARG = String.raw`([-+]?(\d+\.?\d*|\.\d+)(%|deg|rad|grad|turn)?|none)`;
const COLOR_RE = new RegExp(
  String.raw`^(#([0-9a-f]{3,4}|[0-9a-f]{6}|[0-9a-f]{8})|(rgba?|hsla?|hwb|lab|lch|oklab|oklch)\(\s*${COLOR_ARG}([\s,/]+${COLOR_ARG})*\s*\))$`,
  "i",
);

/** Literal colours only. An export is a public page, so a value never carries other CSS. */
const paletteSchema = z.partialRecord(
  z.enum(THEME_TOKENS),
  z.string().regex(COLOR_RE, {
    error: "must be a hex colour or a CSS colour function such as oklch(0.7 0.15 70)",
  }),
);

export const themeSchema = z.strictObject({
  radius: z
    .string()
    .regex(/^\d*\.?\d+(rem|px)$/, { error: "must be a length in rem or px, such as 0.5rem" })
    .optional(),
  light: paletteSchema.optional(),
  dark: paletteSchema.optional(),
});

export type Theme = z.infer<typeof themeSchema>;
export type ThemeParseResult = { ok: true; theme: Theme } | { ok: false; error: string };

export function parseThemeJson(text: string): ThemeParseResult {
  try {
    const parsed = themeSchema.safeParse(JSON.parse(text));
    if (parsed.success) return { ok: true, theme: parsed.data };
    return { ok: false, error: z.prettifyError(parsed.error) };
  } catch (cause) {
    return { ok: false, error: cause instanceof Error ? cause.message : String(cause) };
  }
}

/** Gamma-encoded sRGB colour with channels and alpha in [0, 1]. */
export type SrgbColor = {
  readonly r: number;
  readonly g: number;
  readonly b: number;
  readonly a: number;
};

/** WCAG 2.1 AA minimum contrast ratio for normal text. */
export const MIN_CONTRAST_RATIO = 4.5;
export const THEME_MODES = ["light", "dark"] as const;
export type ThemeMode = (typeof THEME_MODES)[number];

/** Every text-on-surface pair rendered by the UI. */
export const CONTRAST_PAIRS = [
  { foreground: "foreground", background: "background" },
  { foreground: "foreground", background: "card" },
  { foreground: "card-foreground", background: "card" },
  { foreground: "popover-foreground", background: "popover" },
  { foreground: "muted-foreground", background: "popover" },
  { foreground: "secondary-foreground", background: "secondary" },
  { foreground: "foreground", background: "accent" },
  { foreground: "accent-foreground", background: "accent" },
  { foreground: "primary-foreground", background: "primary" },
  { foreground: "muted-foreground", background: "background" },
  { foreground: "muted-foreground", background: "card" },
  { foreground: "primary", background: "background" },
  { foreground: "primary", background: "card" },
  { foreground: "destructive", background: "background" },
  { foreground: "destructive", background: "card" },
  { foreground: "add", background: "background" },
  { foreground: "add", background: "card" },
  { foreground: "del", background: "background" },
  { foreground: "del", background: "card" },
  { foreground: "warn", background: "background" },
  { foreground: "warn", background: "card" },
] as const satisfies readonly {
  readonly foreground: ThemeToken;
  readonly background: ThemeToken;
}[];

export type ContrastToken = (typeof CONTRAST_PAIRS)[number]["foreground" | "background"];
const CONTRAST_TOKENS: readonly ContrastToken[] = [
  ...new Set(CONTRAST_PAIRS.flatMap((pair) => [pair.foreground, pair.background])),
];

/**
 * Built-in default token colours from `src/ui/styles.css` (`:root` and `.dark`).
 * Partial themes overlay these defaults in the UI, so contrast checks merge against them.
 */
export const DEFAULT_THEME_COLORS: Record<ThemeMode, Record<ContrastToken, string>> = {
  light: {
    background: "#f4f6f8",
    foreground: "#171b22",
    card: "#ffffff",
    "card-foreground": "#171b22",
    popover: "#ffffff",
    "popover-foreground": "#171b22",
    primary: "#3d4fd8",
    "primary-foreground": "#ffffff",
    secondary: "#e8ecf1",
    "secondary-foreground": "#171b22",
    "muted-foreground": "#545d68",
    accent: "#e4e8f4",
    "accent-foreground": "#171b22",
    destructive: "#cf222e",
    add: "#1a7f37",
    del: "#cf222e",
    warn: "#8a5a00",
  },
  dark: {
    background: "#12151c",
    foreground: "#e6eaf0",
    card: "#1a1e27",
    "card-foreground": "#e6eaf0",
    popover: "#1a1e27",
    "popover-foreground": "#e6eaf0",
    primary: "#8b9cff",
    "primary-foreground": "#12151c",
    secondary: "#252a33",
    "secondary-foreground": "#e6eaf0",
    "muted-foreground": "#a8b2c1",
    accent: "#2a3148",
    "accent-foreground": "#e6eaf0",
    destructive: "#f85149",
    add: "#3fb950",
    del: "#f85149",
    warn: "#d4a017",
  },
};

type PairInfo = {
  readonly mode: ThemeMode;
  readonly foreground: ContrastToken;
  readonly foregroundValue: string;
  readonly background: ContrastToken;
  readonly backgroundValue: string;
};

export type ContrastFailure = PairInfo & { readonly ratio: number; readonly minimum: number };
export type UncheckedContrastPair = PairInfo & {
  readonly unparsedTokens: readonly ContrastToken[];
};
export type ThemeContrastReport = {
  readonly failures: readonly ContrastFailure[];
  readonly unchecked: readonly UncheckedContrastPair[];
};

const toRgb = converter("rgb");
const clamp01 = (value: number) => Math.min(1, Math.max(0, value));
const SUPPORTED_COLOR_PREFIX = /^(#|rgba?\(|hsla?\(|hwb\(|lab\(|lch\(|oklab\(|oklch\()/;
// culori leaves `/ none` alpha as `undefined` (which would default to 1), whereas CSS Color 4 treats missing alpha as 0.
const NONE_ALPHA = /\/\s*none\s*\)$/;

export function parseCssColor(raw: string): SrgbColor | undefined {
  const input = raw.trim().toLowerCase();
  if (!SUPPORTED_COLOR_PREFIX.test(input)) return undefined;
  const parsed = parseColor(input);
  if (parsed === undefined) return undefined;
  const rgb = toRgb(parsed);
  if (rgb === undefined) return undefined;
  const alpha = NONE_ALPHA.test(input) ? 0 : (rgb.alpha ?? 1);
  return {
    r: clamp01(rgb.r ?? 0),
    g: clamp01(rgb.g ?? 0),
    b: clamp01(rgb.b ?? 0),
    a: clamp01(alpha),
  };
}

export function compositeOver(fg: SrgbColor, bg: SrgbColor): SrgbColor {
  if (fg.a >= 1) return fg;
  const outA = fg.a + bg.a * (1 - fg.a);
  if (outA <= 0) return { r: 0, g: 0, b: 0, a: 0 };
  const bgWeight = bg.a * (1 - fg.a);
  return {
    r: clamp01((fg.r * fg.a + bg.r * bgWeight) / outA),
    g: clamp01((fg.g * fg.a + bg.g * bgWeight) / outA),
    b: clamp01((fg.b * fg.a + bg.b * bgWeight) / outA),
    a: clamp01(outA),
  };
}

const asCuloriRgb = (color: Pick<SrgbColor, "r" | "g" | "b">) => ({
  mode: "rgb" as const,
  r: clamp01(color.r),
  g: clamp01(color.g),
  b: clamp01(color.b),
});

export function relativeLuminance(color: Pick<SrgbColor, "r" | "g" | "b">): number {
  return wcagLuminance(asCuloriRgb(color));
}

export function contrastRatio(fg: SrgbColor, bg: SrgbColor): number {
  const effectiveFg = fg.a < 1 ? compositeOver(fg, bg) : fg;
  return wcagContrast(asCuloriRgb(effectiveFg), asCuloriRgb(bg));
}

function resolveSurface(
  token: ContrastToken,
  color: SrgbColor | undefined,
  backdrop: SrgbColor,
  pageBg: SrgbColor | undefined,
): SrgbColor | undefined {
  if (color === undefined) return undefined;
  if (color.a >= 1) return color;
  if (token === "background") return compositeOver(color, backdrop);
  return pageBg === undefined ? undefined : compositeOver(color, pageBg);
}

export function checkThemeContrast(theme: Theme): ThemeContrastReport {
  const failures: ContrastFailure[] = [];
  const unchecked: UncheckedContrastPair[] = [];

  for (const mode of THEME_MODES) {
    const palette: Record<ContrastToken, string> = { ...DEFAULT_THEME_COLORS[mode] };
    const overrides = theme[mode];
    if (overrides !== undefined) {
      for (const token of CONTRAST_TOKENS) {
        const value = overrides[token];
        if (value !== undefined) palette[token] = value;
      }
    }

    const parsed = new Map(CONTRAST_TOKENS.map((token) => [token, parseCssColor(palette[token])]));
    // Assumed browser canvas backdrop when a theme sets a semi-transparent `background`.
    const backdrop: SrgbColor =
      mode === "light" ? { r: 1, g: 1, b: 1, a: 1 } : { r: 0, g: 0, b: 0, a: 1 };
    const rawBg = parsed.get("background");
    const pageBg = rawBg === undefined ? undefined : compositeOver(rawBg, backdrop);

    for (const { foreground, background } of CONTRAST_PAIRS) {
      const fgColor = parsed.get(foreground);
      const bgColor = parsed.get(background);
      const surface = resolveSurface(background, bgColor, backdrop, pageBg);
      const unparsedTokens: ContrastToken[] = [];
      if (fgColor === undefined) unparsedTokens.push(foreground);
      if (bgColor === undefined) unparsedTokens.push(background);
      else if (surface === undefined) unparsedTokens.push("background");

      const info: PairInfo = {
        mode,
        foreground,
        foregroundValue: palette[foreground],
        background,
        backgroundValue: palette[background],
      };

      if (unparsedTokens.length > 0 || fgColor === undefined || surface === undefined) {
        unchecked.push({ ...info, unparsedTokens });
      } else {
        const ratio = contrastRatio(fgColor, surface);
        if (ratio < MIN_CONTRAST_RATIO) {
          failures.push({ ...info, ratio, minimum: MIN_CONTRAST_RATIO });
        }
      }
    }
  }

  return { failures, unchecked };
}

export function formatContrastFailure(failure: ContrastFailure): string {
  const rounded = failure.ratio.toFixed(2);
  // Never print a failing ratio as meeting the threshold due to half-up rounding (e.g. 4.496 -> 4.50).
  const ratio =
    failure.ratio < failure.minimum && Number(rounded) >= failure.minimum
      ? (Math.floor(failure.ratio * 100) / 100).toFixed(2)
      : rounded;
  return `${failure.mode}: ${failure.foreground} (${failure.foregroundValue}) on ${failure.background} (${failure.backgroundValue}) = ${ratio}:1 (need >= ${failure.minimum}:1)`;
}

export function formatUncheckedContrastPair(pair: UncheckedContrastPair): string {
  return `${pair.mode}: ${pair.foreground} (${pair.foregroundValue}) on ${pair.background} (${pair.backgroundValue}) = unchecked (could not parse ${pair.unparsedTokens.join(", ")})`;
}
