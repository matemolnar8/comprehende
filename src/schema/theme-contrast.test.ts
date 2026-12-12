import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { describe, it } from "vite-plus/test";
import { findPackageRoot } from "../package-root.ts";
import {
  checkThemeContrast,
  compositeOver,
  CONTRAST_PAIRS,
  contrastRatio,
  DEFAULT_THEME_COLORS,
  formatContrastFailure,
  MIN_CONTRAST_RATIO,
  parseCssColor,
  relativeLuminance,
  type SrgbColor,
} from "./theme-contrast.ts";

function assertSrgbClose(
  actual: SrgbColor | undefined,
  expected: readonly [number, number, number, number?],
  tolerance = 0.01,
): void {
  assert.ok(actual !== undefined, "expected colour to parse");
  const [r, g, b, a = 1] = expected;
  assert.ok(Math.abs(actual.r - r) <= tolerance, `r: ${actual.r} vs ${r}`);
  assert.ok(Math.abs(actual.g - g) <= tolerance, `g: ${actual.g} vs ${g}`);
  assert.ok(Math.abs(actual.b - b) <= tolerance, `b: ${actual.b} vs ${b}`);
  assert.ok(Math.abs(actual.a - a) <= tolerance, `a: ${actual.a} vs ${a}`);
}

describe("parseCssColor", () => {
  it("parses 3, 4, 6, and 8 digit hex colours", () => {
    assertSrgbClose(parseCssColor("#f80"), [1, 0x88 / 255, 0, 1], 1e-6);
    assertSrgbClose(parseCssColor("#F808"), [1, 0x88 / 255, 0, 0x88 / 255], 1e-6);
    assertSrgbClose(parseCssColor("#fbbf24"), [251 / 255, 191 / 255, 36 / 255, 1], 1e-6);
    assertSrgbClose(
      parseCssColor("#11223380"),
      [0x11 / 255, 0x22 / 255, 0x33 / 255, 0x80 / 255],
      1e-6,
    );
  });

  it("parses rgb() and rgba() in comma and space syntax", () => {
    assertSrgbClose(parseCssColor("rgb(255, 128, 0)"), [1, 128 / 255, 0, 1], 1e-6);
    assertSrgbClose(parseCssColor("rgb(100%, 50%, 0%)"), [1, 0.5, 0, 1], 1e-6);
    assertSrgbClose(parseCssColor("rgba(255, 0, 0, 0.5)"), [1, 0, 0, 0.5], 1e-6);
    assertSrgbClose(parseCssColor("rgba(255, 0, 0, 50%)"), [1, 0, 0, 0.5], 1e-6);
    assertSrgbClose(parseCssColor("rgb(255 50% 0 / 80%)"), [1, 0.5, 0, 0.8], 1e-6);
    assertSrgbClose(parseCssColor("rgb(255 none 0 / 0.25)"), [1, 0, 0, 0.25], 1e-6);
    assertSrgbClose(parseCssColor("rgb(255 0 0 / none)"), [1, 0, 0, 0], 1e-6);
    assertSrgbClose(parseCssColor("RGB(300 -10 128 / 150%)"), [1, 0, 128 / 255, 1], 1e-6);
  });

  it("parses hsl() and hsla() with all angle units and modern syntax", () => {
    assertSrgbClose(parseCssColor("hsl(0, 100%, 50%)"), [1, 0, 0, 1], 1e-6);
    assertSrgbClose(parseCssColor("hsl(120deg 100% 50%)"), [0, 1, 0, 1], 1e-6);
    assertSrgbClose(parseCssColor("hsl(240 100 50 / 50%)"), [0, 0, 1, 0.5], 1e-6);
    assertSrgbClose(parseCssColor("hsla(0.5turn, 100%, 50%, 0.4)"), [0, 1, 1, 0.4], 1e-6);
    assertSrgbClose(parseCssColor("hsl(200grad 100% 50%)"), [0, 1, 1, 1], 1e-6);
    assertSrgbClose(parseCssColor(`hsl(${Math.PI}rad 100% 50%)`), [0, 1, 1, 1], 1e-4);
    assertSrgbClose(parseCssColor("hsl(-120deg 100% 50%)"), [0, 0, 1, 1], 1e-6);
    assertSrgbClose(parseCssColor("hsl(none 0% 50%)"), [0.5, 0.5, 0.5, 1], 1e-6);
  });

  it("parses hwb() including high whiteness + blackness gray collapse", () => {
    assertSrgbClose(parseCssColor("hwb(0 0% 0%)"), [1, 0, 0, 1], 1e-6);
    assertSrgbClose(parseCssColor("hwb(120deg 20% 30% / 0.6)"), [0.2, 0.7, 0.2, 0.6], 1e-6);
    assertSrgbClose(parseCssColor("hwb(0.5turn 50% 50%)"), [0.5, 0.5, 0.5, 1], 1e-6);
    assertSrgbClose(parseCssColor("hwb(none 60 60)"), [0.5, 0.5, 0.5, 1], 1e-6);
  });

  it("parses lab() and lch() accurately via D50->D65 adaptation", () => {
    assertSrgbClose(parseCssColor("lab(100% 0 0)"), [1, 1, 1, 1], 0.005);
    assertSrgbClose(parseCssColor("lab(0 0 0)"), [0, 0, 0, 1], 0.005);
    assertSrgbClose(parseCssColor("lab(54.2917% 80.8125 69.8851)"), [1, 0, 0, 1], 0.005);
    assertSrgbClose(parseCssColor("lab(87.8181% -79.2873 80.9902)"), [0, 1, 0, 1], 0.005);
    assertSrgbClose(parseCssColor("lab(29.5676% 68.2986 -112.0294)"), [0, 0, 1, 1], 0.005);
    // Percentage a/b: 100% = 125
    assertSrgbClose(parseCssColor("lab(54.2917% 64.65% 55.908% / 80%)"), [1, 0, 0, 0.8], 0.005);
    // LCH equivalent of sRGB red: C = sqrt(80.8125^2 + 69.8851^2) = 106.839, H = 40.852deg
    assertSrgbClose(parseCssColor("lch(54.2917% 106.839 40.852deg)"), [1, 0, 0, 1], 0.005);
    // Percentage C: 100% = 150
    assertSrgbClose(parseCssColor("lch(54.2917% 71.226% 40.852)"), [1, 0, 0, 1], 0.005);
  });

  it("parses oklab() and oklch() accurately", () => {
    assertSrgbClose(parseCssColor("oklab(1 0 0)"), [1, 1, 1, 1], 0.005);
    assertSrgbClose(parseCssColor("oklab(0% 0 0)"), [0, 0, 0, 1], 0.005);
    assertSrgbClose(parseCssColor("oklab(0.627955 0.224863 0.125846)"), [1, 0, 0, 1], 0.005);
    // Percentage a/b: 100% = 0.4
    assertSrgbClose(parseCssColor("oklab(62.7955% 56.2158% 31.4615%)"), [1, 0, 0, 1], 0.005);
    assertSrgbClose(parseCssColor("oklch(0.627955 0.257683 29.2339)"), [1, 0, 0, 1], 0.005);
    assertSrgbClose(parseCssColor("oklch(86.644% 73.7068% 142.4953deg)"), [0, 1, 0, 1], 0.005);
    assertSrgbClose(parseCssColor("oklch(0.452014 0.313214 264.052 / 50%)"), [0, 0, 1, 0.5], 0.005);
    // Tailwind v4 amber-600 -> #e17100
    assertSrgbClose(
      parseCssColor("oklch(0.666 0.179 58.318)"),
      [225 / 255, 113 / 255, 0, 1],
      0.005,
    );
    assertSrgbClose(parseCssColor("oklch(0.5 none none)"), [0.388, 0.388, 0.388, 1], 0.01);
  });

  it("returns undefined cleanly for malformed or unsupported syntax variants", () => {
    for (const invalid of [
      "",
      "#12345",
      "rgb(10 20)",
      "rgb(10 20 30 40 50)",
      "rgb(10, 20, 30 / 0.5)",
      "rgb(255, 50%, 0)",
      "rgb(255, none, 0)",
      "rgb(10deg 20 30)",
      "hsl(120, 100, 50)",
      "hsl(50% 100% 50%)",
      "oklch(0.7, 0.15, 70)",
      "hwb(120, 20%, 30%)",
      "lab(50%, 40, 59.5)",
      "rgb(10 20 30 / 0.5 / 0.5)",
      "rgb(10 20 30 / 10deg)",
    ]) {
      assert.equal(parseCssColor(invalid), undefined, invalid);
    }
  });
});

describe("WCAG 2.1 luminance, compositing, and contrast", () => {
  it("computes reference luminances and contrast ratios", () => {
    const black = parseCssColor("#000000")!;
    const white = parseCssColor("#ffffff")!;
    const amber = parseCssColor("#fbbf24")!;

    assert.equal(relativeLuminance(black), 0);
    assert.equal(relativeLuminance(white), 1);
    assert.equal(contrastRatio(black, white), 21);
    assert.equal(contrastRatio(white, white), 1);
    assert.ok(Math.abs(contrastRatio(amber, white) - 1.669) < 0.005);
  });

  it("composites semi-transparent foregrounds over the surface before computing contrast", () => {
    const white = parseCssColor("#ffffff")!;
    const halfBlack = parseCssColor("rgba(0, 0, 0, 0.5)")!;
    const composed = compositeOver(halfBlack, white);
    assertSrgbClose(composed, [0.5, 0.5, 0.5, 1], 1e-6);

    // 50% black on white is #808080 (~3.95:1), below 4.5:1
    const low = contrastRatio(halfBlack, white);
    assert.ok(low > 3.9 && low < 4.0, `expected ~3.95, got ${low}`);

    // 80% black on white is #333333 (~12.63:1), above 4.5:1
    const high = contrastRatio(parseCssColor("rgb(0 0 0 / 80%)")!, white);
    assert.ok(high > 12.5 && high < 12.7, `expected ~12.63, got ${high}`);
  });
});

describe("styles.css built-in theme defaults", () => {
  it("keeps DEFAULT_THEME_COLORS in sync with src/ui/styles.css and passing >= 4.5:1", async () => {
    const css = await readFile(join(findPackageRoot(), "src/ui/styles.css"), "utf8");
    const readBlock = (selector: string): Record<string, string> => {
      const start = css.indexOf(`\n${selector} {`);
      assert.notEqual(start, -1, `missing ${selector} block in src/ui/styles.css`);
      const block = css.slice(start, css.indexOf("\n}", start));
      const vars: Record<string, string> = {};
      for (const match of block.matchAll(/--([a-z0-9-]+):\s*([^;]+);/g)) {
        const [, name, value] = match;
        if (name !== undefined && value !== undefined) {
          vars[name] = value.trim();
        }
      }
      return vars;
    };

    const cssBlocks = {
      light: readBlock(":root"),
      dark: readBlock(".dark"),
    } as const;

    for (const mode of ["light", "dark"] as const) {
      for (const [token, expected] of Object.entries(DEFAULT_THEME_COLORS[mode])) {
        assert.equal(
          cssBlocks[mode][token],
          expected,
          `DEFAULT_THEME_COLORS.${mode}.${token} drifted from src/ui/styles.css`,
        );
      }
    }

    assert.equal(CONTRAST_PAIRS.length, 21);
    const report = checkThemeContrast({});
    assert.deepEqual(report.unchecked, []);
    assert.deepEqual(report.failures, []);
  });
});

describe("checkThemeContrast", () => {
  it("reports exact failing pairs and ratios", () => {
    const report = checkThemeContrast({
      light: { background: "#ffffff", primary: "#fbbf24" },
    });
    const bgFailure = report.failures.find(
      (f) => f.mode === "light" && f.foreground === "primary" && f.background === "background",
    );
    assert.ok(bgFailure !== undefined);
    assert.equal(
      formatContrastFailure(bgFailure),
      "light: primary (#fbbf24) on background (#ffffff) = 1.67:1 (need >= 4.5:1)",
    );
  });

  it("merges partial themes with built-in defaults to catch clashes", () => {
    // Only overrides light.background to black while leaving built-in dark foreground #171b22
    const report = checkThemeContrast({
      light: { background: "#111111" },
    });
    const fgFailure = report.failures.find(
      (f) => f.mode === "light" && f.foreground === "foreground" && f.background === "background",
    );
    assert.ok(fgFailure !== undefined);
    assert.equal(fgFailure.foregroundValue, DEFAULT_THEME_COLORS.light.foreground);
    assert.equal(fgFailure.backgroundValue, "#111111");
    assert.ok(fgFailure.ratio < MIN_CONTRAST_RATIO);
  });

  it("handles semi-transparent surfaces composited over background", () => {
    const passing = checkThemeContrast({
      dark: { accent: "rgb(255 255 255 / 10%)", "accent-foreground": "#e6eaf0" },
    });
    assert.deepEqual(passing.failures, []);

    const failing = checkThemeContrast({
      dark: { accent: "rgb(255 255 255 / 80%)", "accent-foreground": "#e6eaf0" },
    });
    assert.equal(
      failing.failures.some((f) => f.mode === "dark" && f.foreground === "accent-foreground"),
      true,
    );
  });

  it("reports unparseable rare syntax variants as unchecked without crashing", () => {
    const report = checkThemeContrast({
      light: { primary: "oklch(0.7, 0.15, 70)" },
    });
    assert.equal(report.failures.length, 0);
    assert.equal(report.unchecked.length, 3);
    assert.ok(
      report.unchecked.every(
        (pair) => pair.mode === "light" && pair.unparsedTokens.includes("primary"),
      ),
    );
  });

  it("never formats a failing ratio just below 4.5 as 4.50:1", () => {
    // Verify formatting helper does not round 4.496 up to 4.50 when failing
    const text = formatContrastFailure({
      mode: "light",
      foreground: "primary",
      foregroundValue: "#767677",
      background: "background",
      backgroundValue: "#ffffff",
      ratio: 4.496,
      minimum: MIN_CONTRAST_RATIO,
    });
    assert.equal(text, "light: primary (#767677) on background (#ffffff) = 4.49:1 (need >= 4.5:1)");
  });

  it("checks foreground on accent/card, muted-foreground on popover, and multiline colour functions", () => {
    const report = checkThemeContrast({
      light: {
        accent: "#3d4fd8",
        "accent-foreground": "#ffffff",
        card: "#171b22",
        "card-foreground": "#ffffff",
        popover: "#12151c",
        "popover-foreground": "#e6eaf0",
      },
    });
    const keys = new Set(report.failures.map((f) => `${f.mode}:${f.foreground}@${f.background}`));
    assert.ok(keys.has("light:foreground@accent"));
    assert.ok(keys.has("light:foreground@card"));
    assert.ok(keys.has("light:muted-foreground@popover"));

    const multiline = parseCssColor("rgb(\n255 0 0\n)");
    assert.deepEqual(multiline, { r: 1, g: 0, b: 0, a: 1 });
  });
});
