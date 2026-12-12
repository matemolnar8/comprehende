import type { Theme, ThemeToken } from "./theme.ts";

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
export const DEFAULT_THEME_COLORS = {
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
} as const satisfies Record<ThemeMode, Record<ContrastToken, string>>;

export type ContrastFailure = {
  readonly mode: ThemeMode;
  readonly foreground: ContrastToken;
  readonly foregroundValue: string;
  readonly background: ContrastToken;
  readonly backgroundValue: string;
  readonly ratio: number;
  readonly minimum: number;
};

export type UncheckedContrastPair = {
  readonly mode: ThemeMode;
  readonly foreground: ContrastToken;
  readonly foregroundValue: string;
  readonly background: ContrastToken;
  readonly backgroundValue: string;
  readonly unparsedTokens: readonly ContrastToken[];
};

export type ThemeContrastReport = {
  readonly failures: readonly ContrastFailure[];
  readonly unchecked: readonly UncheckedContrastPair[];
};

type ParsedArg =
  | { readonly kind: "none" }
  | { readonly kind: "number"; readonly value: number }
  | { readonly kind: "percent"; readonly value: number }
  | { readonly kind: "angle"; readonly degrees: number };

const HEX_RE = /^#([0-9a-f]{3}|[0-9a-f]{4}|[0-9a-f]{6}|[0-9a-f]{8})$/i;
const FN_RE = /^([a-z]+)\(([\s\S]*)\)$/i;
const ARG_RE = /^([-+]?(?:\d+\.?\d*|\.\d+))(%|deg|rad|grad|turn)?$/i;

// CIE D50 white point and combined Bradford D50->D65 -> linear sRGB matrix (CSS Color 4).
const D50_X = 0.3457 / 0.3585;
const D50_Y = 1.0;
const D50_Z = (1.0 - 0.3457 - 0.3585) / 0.3585;
const LAB_KAPPA = 24389 / 27;
const LAB_EPSILON = 216 / 24389;

const LEGACY_COMMA_FUNCTIONS = new Set(["rgb", "rgba", "hsl", "hsla"]);

/**
 * Parses a literal CSS colour (`#rgb`, `#rgba`, `#rrggbb`, `#rrggbbaa`, `rgb()`, `rgba()`,
 * `hsl()`, `hsla()`, `hwb()`, `lab()`, `lch()`, `oklab()`, `oklch()`) into sRGB.
 * Returns `undefined` when the syntax cannot be parsed.
 */
export function parseCssColor(raw: string): SrgbColor | undefined {
  const input = raw.trim();
  const hexMatch = HEX_RE.exec(input);
  if (hexMatch?.[1] !== undefined) {
    return parseHex(hexMatch[1]);
  }

  const fnMatch = FN_RE.exec(input);
  if (fnMatch?.[1] === undefined || fnMatch[2] === undefined) {
    return undefined;
  }

  const fn = fnMatch[1].toLowerCase();
  const parsedArgs = parseFunctionArgs(fn, fnMatch[2]);
  if (parsedArgs === undefined) {
    return undefined;
  }

  const { channels, alpha: alphaArg, legacy } = parsedArgs;
  const alpha = resolveAlpha(alphaArg, !legacy);
  if (alpha === undefined) {
    return undefined;
  }

  const [c0, c1, c2] = channels;
  switch (fn) {
    case "rgb":
    case "rgba": {
      if (legacy && !(c0.kind === c1.kind && c1.kind === c2.kind)) {
        return undefined;
      }
      const r = resolveUnit(c0, 1 / 100, 1 / 255, !legacy);
      const g = resolveUnit(c1, 1 / 100, 1 / 255, !legacy);
      const b = resolveUnit(c2, 1 / 100, 1 / 255, !legacy);
      if (r === undefined || g === undefined || b === undefined) {
        return undefined;
      }
      return { r: clamp01(r), g: clamp01(g), b: clamp01(b), a: alpha };
    }
    case "hsl":
    case "hsla": {
      const h = resolveHue(c0, !legacy);
      if (legacy && (c1.kind !== "percent" || c2.kind !== "percent")) {
        return undefined;
      }
      const s = resolveUnit(c1, 1, 1, !legacy);
      const l = resolveUnit(c2, 1, 1, !legacy);
      if (h === undefined || s === undefined || l === undefined) {
        return undefined;
      }
      const [r, g, b] = hslToSrgb(h, s, l);
      return { r, g, b, a: alpha };
    }
    case "hwb": {
      const h = resolveHue(c0, true);
      const w = resolveUnit(c1, 1, 1, true);
      const b = resolveUnit(c2, 1, 1, true);
      if (h === undefined || w === undefined || b === undefined) {
        return undefined;
      }
      const [r, g, bl] = hwbToSrgb(h, w, b);
      return { r, g, b: bl, a: alpha };
    }
    case "lab": {
      const L = resolveUnit(c0, 1, 1, true);
      const a = resolveUnit(c1, 1.25, 1, true);
      const b = resolveUnit(c2, 1.25, 1, true);
      if (L === undefined || a === undefined || b === undefined) {
        return undefined;
      }
      const [r, g, bl] = labToSrgb(clamp(L, 0, 100), a, b);
      return { r, g, b: bl, a: alpha };
    }
    case "lch": {
      const L = resolveUnit(c0, 1, 1, true);
      const C = resolveUnit(c1, 1.5, 1, true);
      const H = resolveHue(c2, true);
      if (L === undefined || C === undefined || H === undefined) {
        return undefined;
      }
      const chroma = Math.max(0, C);
      const rad = (H * Math.PI) / 180;
      const [r, g, bl] = labToSrgb(
        clamp(L, 0, 100),
        chroma * Math.cos(rad),
        chroma * Math.sin(rad),
      );
      return { r, g, b: bl, a: alpha };
    }
    case "oklab": {
      const L = resolveUnit(c0, 1 / 100, 1, true);
      const a = resolveUnit(c1, 0.004, 1, true);
      const b = resolveUnit(c2, 0.004, 1, true);
      if (L === undefined || a === undefined || b === undefined) {
        return undefined;
      }
      const [r, g, bl] = oklabToSrgb(clamp01(L), a, b);
      return { r, g, b: bl, a: alpha };
    }
    case "oklch": {
      const L = resolveUnit(c0, 1 / 100, 1, true);
      const C = resolveUnit(c1, 0.004, 1, true);
      const H = resolveHue(c2, true);
      if (L === undefined || C === undefined || H === undefined) {
        return undefined;
      }
      const chroma = Math.max(0, C);
      const rad = (H * Math.PI) / 180;
      const [r, g, bl] = oklabToSrgb(clamp01(L), chroma * Math.cos(rad), chroma * Math.sin(rad));
      return { r, g, b: bl, a: alpha };
    }
    default:
      return undefined;
  }
}

/** Composites `foreground` over `background` using sRGB source-over alpha blending. */
export function compositeOver(foreground: SrgbColor, background: SrgbColor): SrgbColor {
  if (foreground.a >= 1) {
    return foreground;
  }
  const outA = foreground.a + background.a * (1 - foreground.a);
  if (outA <= 0) {
    return { r: 0, g: 0, b: 0, a: 0 };
  }
  const inv = background.a * (1 - foreground.a);
  return {
    r: clamp01((foreground.r * foreground.a + background.r * inv) / outA),
    g: clamp01((foreground.g * foreground.a + background.g * inv) / outA),
    b: clamp01((foreground.b * foreground.a + background.b * inv) / outA),
    a: clamp01(outA),
  };
}

/** WCAG 2.1 relative luminance for an opaque sRGB colour. */
export function relativeLuminance(color: Pick<SrgbColor, "r" | "g" | "b">): number {
  return (
    0.2126 * srgbToLinear(color.r) + 0.7152 * srgbToLinear(color.g) + 0.0722 * srgbToLinear(color.b)
  );
}

/**
 * WCAG 2.1 contrast ratio `(L1 + 0.05) / (L2 + 0.05)` against an opaque `background`,
 * compositing semi-transparent foregrounds over `background`.
 */
export function contrastRatio(foreground: SrgbColor, background: SrgbColor): number {
  const effectiveFg = foreground.a < 1 ? compositeOver(foreground, background) : foreground;
  const l1 = relativeLuminance(effectiveFg);
  const l2 = relativeLuminance(background);
  return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
}

/** Checks every UI text-on-surface contrast pair in both modes, merging omitted tokens with built-in defaults. */
export function checkThemeContrast(theme: Theme): ThemeContrastReport {
  const failures: ContrastFailure[] = [];
  const unchecked: UncheckedContrastPair[] = [];

  for (const mode of THEME_MODES) {
    const palette = resolveModePalette(mode, theme[mode]);
    const parsed = new Map<ContrastToken, SrgbColor | undefined>();
    for (const token of CONTRAST_TOKENS) {
      parsed.set(token, parseCssColor(palette[token]));
    }

    // Assumed browser canvas backdrop when a theme sets a semi-transparent `background`.
    const pageBackdrop: SrgbColor =
      mode === "light" ? { r: 1, g: 1, b: 1, a: 1 } : { r: 0, g: 0, b: 0, a: 1 };
    const bgParsed = parsed.get("background");
    const resolvedPageBg =
      bgParsed === undefined ? undefined : compositeOver(bgParsed, pageBackdrop);

    for (const pair of CONTRAST_PAIRS) {
      const fgColor = parsed.get(pair.foreground);
      const bgColor = parsed.get(pair.background);
      const unparsed: ContrastToken[] = [];
      if (fgColor === undefined) {
        unparsed.push(pair.foreground);
      }
      if (bgColor === undefined) {
        unparsed.push(pair.background);
      }
      const surface =
        bgColor === undefined
          ? undefined
          : bgColor.a >= 1
            ? bgColor
            : pair.background === "background"
              ? compositeOver(bgColor, pageBackdrop)
              : resolvedPageBg === undefined
                ? undefined
                : compositeOver(bgColor, resolvedPageBg);
      if (bgColor !== undefined && surface === undefined) {
        unparsed.push("background");
      }
      if (unparsed.length > 0 || fgColor === undefined || surface === undefined) {
        unchecked.push({
          mode,
          foreground: pair.foreground,
          foregroundValue: palette[pair.foreground],
          background: pair.background,
          backgroundValue: palette[pair.background],
          unparsedTokens: unparsed,
        });
        continue;
      }

      const ratio = contrastRatio(fgColor, surface);
      if (ratio < MIN_CONTRAST_RATIO) {
        failures.push({
          mode,
          foreground: pair.foreground,
          foregroundValue: palette[pair.foreground],
          background: pair.background,
          backgroundValue: palette[pair.background],
          ratio,
          minimum: MIN_CONTRAST_RATIO,
        });
      }
    }
  }

  return { failures, unchecked };
}

export function formatContrastFailure(failure: ContrastFailure): string {
  return `${failure.mode}: ${failure.foreground} (${failure.foregroundValue}) on ${failure.background} (${failure.backgroundValue}) = ${formatRatio(failure.ratio, failure.minimum)}:1 (need >= ${failure.minimum}:1)`;
}

export function formatUncheckedContrastPair(pair: UncheckedContrastPair): string {
  return `${pair.mode}: ${pair.foreground} (${pair.foregroundValue}) on ${pair.background} (${pair.backgroundValue}) = unchecked (could not parse ${pair.unparsedTokens.join(", ")})`;
}

function formatRatio(ratio: number, minimum: number): string {
  const rounded = ratio.toFixed(2);
  // Never print a failing ratio as meeting the threshold due to half-up rounding (e.g. 4.496 -> 4.50).
  if (ratio < minimum && Number(rounded) >= minimum) {
    return (Math.floor(ratio * 100) / 100).toFixed(2);
  }
  return rounded;
}

function resolveModePalette(
  mode: ThemeMode,
  overrides: Theme[ThemeMode],
): Record<ContrastToken, string> {
  const merged: Record<ContrastToken, string> = { ...DEFAULT_THEME_COLORS[mode] };
  if (overrides === undefined) {
    return merged;
  }
  for (const token of CONTRAST_TOKENS) {
    const value = overrides[token];
    if (value !== undefined) {
      merged[token] = value;
    }
  }
  return merged;
}

function parseHex(digits: string): SrgbColor {
  if (digits.length === 3 || digits.length === 4) {
    const r = Number.parseInt(digits[0]! + digits[0]!, 16) / 255;
    const g = Number.parseInt(digits[1]! + digits[1]!, 16) / 255;
    const b = Number.parseInt(digits[2]! + digits[2]!, 16) / 255;
    const a = digits.length === 4 ? Number.parseInt(digits[3]! + digits[3]!, 16) / 255 : 1;
    return { r, g, b, a };
  }
  const r = Number.parseInt(digits.slice(0, 2), 16) / 255;
  const g = Number.parseInt(digits.slice(2, 4), 16) / 255;
  const b = Number.parseInt(digits.slice(4, 6), 16) / 255;
  const a = digits.length === 8 ? Number.parseInt(digits.slice(6, 8), 16) / 255 : 1;
  return { r, g, b, a };
}

function parseFunctionArgs(
  fn: string,
  body: string,
):
  | {
      channels: [ParsedArg, ParsedArg, ParsedArg];
      alpha: ParsedArg | undefined;
      legacy: boolean;
    }
  | undefined {
  const trimmed = body.trim();
  if (trimmed === "") {
    return undefined;
  }

  if (trimmed.includes(",")) {
    if (!LEGACY_COMMA_FUNCTIONS.has(fn) || trimmed.includes("/")) {
      return undefined;
    }
    const rawParts = trimmed.split(",").map((part) => part.trim());
    if (rawParts.length !== 3 && rawParts.length !== 4) {
      return undefined;
    }
    const parsed = rawParts.map(parseArg);
    if (parsed.some((arg) => arg === undefined || arg.kind === "none")) {
      return undefined;
    }
    return {
      channels: [parsed[0]!, parsed[1]!, parsed[2]!],
      alpha: parsed[3],
      legacy: true,
    };
  }

  const slashParts = trimmed.split("/");
  if (slashParts.length > 2) {
    return undefined;
  }
  const channelTokens = slashParts[0]!.trim().split(/\s+/).filter(Boolean);
  if (channelTokens.length !== 3) {
    return undefined;
  }
  const channels = channelTokens.map(parseArg);
  if (channels.some((arg) => arg === undefined)) {
    return undefined;
  }

  let alpha: ParsedArg | undefined;
  if (slashParts.length === 2) {
    const alphaRaw = slashParts[1]!.trim();
    if (alphaRaw === "" || /\s/.test(alphaRaw)) {
      return undefined;
    }
    alpha = parseArg(alphaRaw);
    if (alpha === undefined) {
      return undefined;
    }
  }

  return {
    channels: [channels[0]!, channels[1]!, channels[2]!],
    alpha,
    legacy: false,
  };
}

function parseArg(token: string): ParsedArg | undefined {
  if (token.toLowerCase() === "none") {
    return { kind: "none" };
  }
  const match = ARG_RE.exec(token);
  if (match?.[1] === undefined) {
    return undefined;
  }
  const value = Number(match[1]);
  if (!Number.isFinite(value)) {
    return undefined;
  }
  const unit = match[2]?.toLowerCase();
  switch (unit) {
    case undefined:
      return { kind: "number", value };
    case "%":
      return { kind: "percent", value };
    case "deg":
      return { kind: "angle", degrees: value };
    case "rad":
      return { kind: "angle", degrees: (value * 180) / Math.PI };
    case "grad":
      return { kind: "angle", degrees: value * 0.9 };
    case "turn":
      return { kind: "angle", degrees: value * 360 };
    default:
      return undefined;
  }
}

function resolveAlpha(arg: ParsedArg | undefined, allowNone: boolean): number | undefined {
  if (arg === undefined) {
    return 1;
  }
  if (arg.kind === "none") {
    return allowNone ? 0 : undefined;
  }
  if (arg.kind === "number") {
    return clamp01(arg.value);
  }
  if (arg.kind === "percent") {
    return clamp01(arg.value / 100);
  }
  return undefined;
}

function resolveHue(arg: ParsedArg, allowNone: boolean): number | undefined {
  if (arg.kind === "none") {
    return allowNone ? 0 : undefined;
  }
  if (arg.kind === "angle") {
    return normalizeHue(arg.degrees);
  }
  if (arg.kind === "number") {
    return normalizeHue(arg.value);
  }
  return undefined;
}

function resolveUnit(
  arg: ParsedArg,
  percentScale: number,
  numberScale: number,
  allowNone: boolean,
): number | undefined {
  if (arg.kind === "none") {
    return allowNone ? 0 : undefined;
  }
  if (arg.kind === "percent") {
    return arg.value * percentScale;
  }
  if (arg.kind === "number") {
    return arg.value * numberScale;
  }
  return undefined;
}

function normalizeHue(degrees: number): number {
  return ((degrees % 360) + 360) % 360;
}

function hslToSrgb(h: number, sat: number, light: number): [number, number, number] {
  const s = clamp(sat, 0, 100) / 100;
  const l = clamp(light, 0, 100) / 100;
  const a = s * Math.min(l, 1 - l);
  const channel = (n: number): number => {
    const k = (n + h / 30) % 12;
    return clamp01(l - a * Math.max(-1, Math.min(k - 3, 9 - k, 1)));
  };
  return [channel(0), channel(8), channel(4)];
}

function hwbToSrgb(h: number, whiteness: number, blackness: number): [number, number, number] {
  const w = whiteness / 100;
  const b = blackness / 100;
  if (w + b >= 1) {
    const gray = clamp01(w / (w + b));
    return [gray, gray, gray];
  }
  const [r, g, bl] = hslToSrgb(h, 100, 50);
  const factor = 1 - w - b;
  return [clamp01(r * factor + w), clamp01(g * factor + w), clamp01(bl * factor + w)];
}

function labToSrgb(L: number, a: number, b: number): [number, number, number] {
  const f1 = (L + 16) / 116;
  const f0 = a / 500 + f1;
  const f2 = f1 - b / 200;

  const x = f0 ** 3 > LAB_EPSILON ? f0 ** 3 : (116 * f0 - 16) / LAB_KAPPA;
  const y = L > LAB_KAPPA * LAB_EPSILON ? ((L + 16) / 116) ** 3 : L / LAB_KAPPA;
  const z = f2 ** 3 > LAB_EPSILON ? f2 ** 3 : (116 * f2 - 16) / LAB_KAPPA;

  const X = x * D50_X;
  const Y = y * D50_Y;
  const Z = z * D50_Z;

  // XYZ-D50 -> XYZ-D65 (Bradford) -> linear sRGB
  const lr = 3.1341358529 * X - 1.617385998 * Y - 0.4906622179 * Z;
  const lg = -0.9787954766 * X + 1.9162543774 * Y + 0.0334428734 * Z;
  const lb = 0.0719553926 * X - 0.2289767598 * Y + 1.4053860351 * Z;

  return [linearToSrgb(lr), linearToSrgb(lg), linearToSrgb(lb)];
}

function oklabToSrgb(L: number, a: number, b: number): [number, number, number] {
  const l_ = L + 0.3963377774 * a + 0.2158037573 * b;
  const m_ = L - 0.1055613458 * a - 0.0638541728 * b;
  const s_ = L - 0.0894841775 * a - 1.291485548 * b;

  const l = l_ * l_ * l_;
  const m = m_ * m_ * m_;
  const s = s_ * s_ * s_;

  const lr = 4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s;
  const lg = -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s;
  const lb = -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s;

  return [linearToSrgb(lr), linearToSrgb(lg), linearToSrgb(lb)];
}

function linearToSrgb(channel: number): number {
  const clamped = clamp01(channel);
  return clamped <= 0.0031308 ? 12.92 * clamped : 1.055 * clamped ** (1 / 2.4) - 0.055;
}

function srgbToLinear(channel: number): number {
  const clamped = clamp01(channel);
  return clamped <= 0.04045 ? clamped / 12.92 : ((clamped + 0.055) / 1.055) ** 2.4;
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

function clamp01(value: number): number {
  return clamp(value, 0, 1);
}
