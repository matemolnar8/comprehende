import { useCallback, useEffect, useSyncExternalStore } from "react";
import type { ThemeSource } from "../../api/theme.ts";
import type { Theme } from "../../schema/theme.ts";
import { DEFAULT_SHIKI_THEMES } from "../../schema/types.ts";
import { persistedStore } from "./storage.ts";

export type ThemePreference = "light" | "dark" | "auto";
export type ResolvedTheme = "light" | "dark";
/** Which colours the UI shows: a theme file's, or the built-in ones. */
export type ThemeChoice = ThemeSource | "default";
export type MonoFont = "plex" | "iosevka";
export type MarkdownView = "rendered" | "source";

export const THEME_STORAGE_KEY = "comprehende.theme";
export const THEME_CHOICE_STORAGE_KEY = "comprehende.theme-choice";
export const MONO_FONT_STORAGE_KEY = "comprehende.mono-font";
export const MARKDOWN_VIEW_STORAGE_KEY = "comprehende.markdown-view";

/** Registered in `PierreDiff.tsx` from GitHub's themes using `SYNTAX_RECOLORS`. */
export const DIFF_THEMES = { dark: "comprehende-dark", light: "comprehende-light" } as const;

const STORED_CHOICES = ["project", "user", "default"] as const satisfies readonly ThemeChoice[];
const DARK_MEDIA_QUERY = "(prefers-color-scheme: dark)";

export function parseThemePreference(raw: string | null): ThemePreference {
  return raw === "light" || raw === "dark" || raw === "auto" ? raw : "auto";
}

export function resolveTheme(preference: ThemePreference, prefersDark: boolean): ResolvedTheme {
  if (preference !== "auto") return preference;
  return prefersDark ? "dark" : "light";
}

/** Cycles auto, the theme opposite to the OS, then the OS theme, so the first two clicks both change the page. */
export function nextThemePreference(
  preference: ThemePreference,
  system: ResolvedTheme,
): ThemePreference {
  const opposite = system === "dark" ? "light" : "dark";
  if (preference === "auto") return opposite;
  if (preference === opposite) return system;
  return "auto";
}

export function applyResolvedTheme(theme: ResolvedTheme): void {
  document.documentElement.classList.toggle("dark", theme === "dark");
  document.documentElement.style.colorScheme = theme;
}

export function parseThemeChoice(raw: string | null): ThemeChoice | undefined {
  return STORED_CHOICES.find((choice) => choice === raw);
}

/** The stored themeChoice when the review has it, else the first theme: the project's, then the user's. */
export function pickThemeChoice(
  themes: readonly { source: ThemeSource }[],
  stored: ThemeChoice | undefined,
): ThemeChoice {
  if (stored === "default") return stored;
  return (themes.find((theme) => theme.source === stored) ?? themes[0])?.source ?? "default";
}

/**
 * Adopts a sheet that sets the theme's variables over `styles.css`. Each mode's selector is more
 * specific than the built-in `:root` and `.dark`, so a light value never shows in dark mode.
 * Returns the cleanup.
 */
export function applyCustomTheme(theme: Theme): () => void {
  const sheet = new CSSStyleSheet();
  const rules: [string, Record<string, string | undefined>][] = [
    [":root", { radius: theme.radius }],
    [":root:not(.dark)", theme.light ?? {}],
    [":root.dark", theme.dark ?? {}],
  ];
  for (const [selector, values] of rules) {
    const rule = sheet.cssRules[sheet.insertRule(`${selector} {}`, sheet.cssRules.length)];
    if (!(rule instanceof CSSStyleRule)) continue;
    for (const [token, value] of Object.entries(values)) {
      if (value !== undefined) rule.style.setProperty(`--${token}`, value);
    }
  }
  document.adoptedStyleSheets = [...document.adoptedStyleSheets, sheet];
  return () => {
    document.adoptedStyleSheets = document.adoptedStyleSheets.filter((item) => item !== sheet);
  };
}

export function parseMonoFont(raw: string | null): MonoFont {
  return raw === "iosevka" ? "iosevka" : "plex";
}

export function nextMonoFont(font: MonoFont): MonoFont {
  return font === "plex" ? "iosevka" : "plex";
}

export function applyMonoFont(font: MonoFont): void {
  document.documentElement.dataset.monoFont = font;
}

export function parseMarkdownView(raw: string | null): MarkdownView {
  return raw === "source" ? "source" : "rendered";
}

const themePrefStore = persistedStore(THEME_STORAGE_KEY, parseThemePreference);
const themeChoiceStore = persistedStore<ThemeChoice | undefined>(
  THEME_CHOICE_STORAGE_KEY,
  parseThemeChoice,
  (choice) => choice ?? "",
);
const monoFontStore = persistedStore(MONO_FONT_STORAGE_KEY, parseMonoFont);
const markdownViewStore = persistedStore(MARKDOWN_VIEW_STORAGE_KEY, parseMarkdownView);

/** Shared `prefers-color-scheme: dark` store so every diff card shares one `matchMedia` listener. */
const darkMediaListeners = new Set<() => void>();
let darkMediaQuery: MediaQueryList | null = null;

function getDarkMediaQuery(): MediaQueryList | null {
  if (typeof window === "undefined" || typeof window.matchMedia !== "function") return null;
  darkMediaQuery ??= window.matchMedia(DARK_MEDIA_QUERY);
  return darkMediaQuery;
}

function onDarkMediaChange(): void {
  for (const listener of darkMediaListeners) listener();
}

function subscribePrefersDark(listener: () => void): () => void {
  const media = getDarkMediaQuery();
  if (media === null) return () => {};
  if (darkMediaListeners.size === 0) {
    media.addEventListener("change", onDarkMediaChange);
  }
  darkMediaListeners.add(listener);
  return () => {
    darkMediaListeners.delete(listener);
    if (darkMediaListeners.size === 0) {
      media.removeEventListener("change", onDarkMediaChange);
    }
  };
}

function getPrefersDarkSnapshot(): boolean {
  return getDarkMediaQuery()?.matches ?? false;
}

function usePrefersDark(): boolean {
  return useSyncExternalStore(subscribePrefersDark, getPrefersDarkSnapshot, () => false);
}

export function useTheme() {
  const preference = themePrefStore.use();
  const themeChoice = themeChoiceStore.use();
  const prefersDark = usePrefersDark();
  const resolved = resolveTheme(preference, prefersDark);
  const system = resolveTheme("auto", prefersDark);
  return {
    preference,
    resolved,
    system,
    setPreference: themePrefStore.set,
    themeChoice,
    setThemeChoice: themeChoiceStore.set as (next: ThemeChoice) => void,
  };
}

/** Syncs the resolved theme class onto `document.documentElement`. Call once at the app root. */
export function useSyncThemeEffect(): void {
  const { resolved } = useTheme();
  useEffect(() => {
    applyResolvedTheme(resolved);
  }, [resolved]);
}

export function useMonoFont() {
  const font = monoFontStore.use();
  const toggleMonoFont = useCallback(() => {
    monoFontStore.set(nextMonoFont(monoFontStore.get()));
  }, []);
  return { font, toggleMonoFont };
}

/** Syncs the mono font attribute onto `document.documentElement`. Call once at the app root. */
export function useSyncMonoFontEffect(): void {
  const font = monoFontStore.use();
  useEffect(() => {
    applyMonoFont(font);
  }, [font]);
}

export const useMarkdownView = markdownViewStore.use;
export const setMarkdownView = markdownViewStore.set;
export const toggleMarkdownView = () =>
  markdownViewStore.set(markdownViewStore.get() === "rendered" ? "source" : "rendered");

type ThemeSetting = { scope?: string | string[]; settings: { foreground?: string } };
type RecolorableTheme = { name: string; settings?: ThemeSetting[]; tokenColors?: ThemeSetting[] };
type SyntaxRecolor = {
  /** Bundled shiki theme to start from. */
  base: string;
  /** Old token colour to new one. Each rule is repainted once, from its original colour. */
  colors: Readonly<Record<string, string>>;
  /** Numbers keep a colour even when the constants around them go neutral. */
  number: string;
};

/**
 * GitHub's syntax colours, calmed down. Keywords move off red, because red means a deleted line.
 * Names, types, and constants go neutral, so the UI's blue-violet primary does not blend into the
 * code. Only keywords, strings, and numbers keep a colour. Dark comments go one step lighter, so they
 * stay easy to read on the dark card.
 */
export const SYNTAX_RECOLORS = {
  light: {
    base: DEFAULT_SHIKI_THEMES.light,
    colors: { "#d73a49": "#6f42c1", "#6f42c1": "#24292e", "#005cc5": "#24292e" },
    number: "#005cc5",
  },
  dark: {
    base: DEFAULT_SHIKI_THEMES.dark,
    colors: {
      "#f97583": "#b392f0",
      "#b392f0": "#e1e4e8",
      "#79b8ff": "#e1e4e8",
      "#6a737d": "#a8b2c1",
    },
    number: "#79b8ff",
  },
} as const satisfies Record<"light" | "dark", SyntaxRecolor>;

/** A copy of `theme` named `name`, with token colours repainted and a number rule added. */
export function recolorTheme<T extends RecolorableTheme>(
  theme: T,
  name: string,
  recolor: Pick<SyntaxRecolor, "colors" | "number">,
): T {
  const colors = new Map(
    Object.entries(recolor.colors).map(([from, to]) => [from.toLowerCase(), to]),
  );
  const paint = (rules: ThemeSetting[]) =>
    rules.map((rule) => {
      const replacement = colors.get(rule.settings.foreground?.toLowerCase() ?? "");
      return replacement === undefined
        ? rule
        : { ...rule, settings: { ...rule.settings, foreground: replacement } };
    });
  return {
    ...theme,
    name,
    settings: theme.settings === undefined ? undefined : paint(theme.settings),
    tokenColors:
      theme.tokenColors === undefined
        ? undefined
        : [
            ...paint(theme.tokenColors),
            { scope: "constant.numeric", settings: { foreground: recolor.number } },
          ],
  };
}
