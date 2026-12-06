import { mkdir, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { git } from "../git/exec.ts";
import { initEmptyRepo } from "./init-repo.ts";
import { encodePng } from "./png.ts";

const BASE_COMMIT_DATE = "2026-01-15T12:00:00Z";
const HEAD_COMMIT_DATE = "2026-01-16T12:00:00Z";

export const SECRET_ADD = "UNIQUE_ADDED_LINE_CONTENT_7f3a";
export const SECRET_DEL = "UNIQUE_REMOVED_LINE_CONTENT_9c1b";

const UTIL_BASE = [
  'export const label = "util";',
  "export function help(): number {",
  "  return 1;",
  "}",
  "export function keep(): string {",
  '  return "stable-for-rename-detection";',
  "}",
  "",
].join("\n");

const MOVED_BLOCK = [
  "export function movedBlock(): number {",
  "  const value = 42;",
  '  const label = "relocated-body-text";',
  "  return value + label.length;",
  "}",
].join("\n");

/** Plain PNGs, not Git LFS pointers. Base is green and head is blue, so a stray head pixel shows. */
export const EXAMPLE_IMAGES = {
  "images/taller.png": { base: [120, 60], head: [120, 120] },
  "images/wider.png": { base: [60, 60], head: [120, 60] },
  "images/smaller.png": { base: [160, 90], head: [80, 45] },
} as const satisfies Record<string, { base: Size; head: Size }>;
export const IMAGE_BASE_RGB = [26, 127, 55] as const;
export const IMAGE_HEAD_RGB = [61, 79, 216] as const;
type Size = readonly [width: number, height: number];

/** A Markdown file whose change adds HTML and two images: one this change adds pixels to, one it leaves alone. */
const GUIDE_BASE = "# Guide\n\nStart the app with `start()`.\n";
const GUIDE_HEAD = [
  "# Guide",
  "",
  "Start the app with `start()`.",
  "",
  "<details>",
  "<summary>Why beta</summary>",
  "",
  "The ticket asks for the **beta** name.",
  "",
  "</details>",
  "",
  "![Taller shot](../images/taller.png)",
  "",
  "![Architecture](../images/arch.png)",
  "",
].join("\n");

export type ExampleRepo = {
  root: string;
  base: string;
  head: string;
};

export async function createExampleRepo(root: string): Promise<ExampleRepo> {
  await initEmptyRepo(root);

  await mkdir(join(root, "src"), { recursive: true });
  await mkdir(join(root, "assets"), { recursive: true });

  await writeFile(join(root, "src/app.ts"), appFile("alpha", SECRET_DEL), "utf8");
  await writeFile(join(root, "src/util.ts"), UTIL_BASE, "utf8");
  await writeFile(join(root, "src/types.ts"), "export type Id = string;\n", "utf8");
  await writeFile(
    join(root, "src/keep.ts"),
    "export const kept = 1;\nexport const still = 2;\n",
    "utf8",
  );
  await writeFile(
    join(root, "src/alpha.ts"),
    `export const stay = 1;\n${MOVED_BLOCK}\nexport const tail = 1;\n`,
    "utf8",
  );
  await writeFile(join(root, "src/beta.ts"), "export const other = 1;\n", "utf8");
  await writeFile(join(root, "README.md"), "# Example\n\nBase readme.\n", "utf8");
  await writeFile(join(root, "assets/dot.bin"), Buffer.from([0x00, 0x01, 0x02, 0x03, 0xff]));
  await writeFile(join(root, "src/legacy.ts"), "export const legacy = 1;\nexport const old = 2;\n");
  await mkdir(join(root, "docs"), { recursive: true });
  await writeFile(join(root, "docs/guide.md"), GUIDE_BASE, "utf8");
  await mkdir(join(root, "images"), { recursive: true });
  await writeFile(join(root, "images/arch.png"), solidPng([90, 60], [90, 96, 108]));
  await writeImages(root, "base", IMAGE_BASE_RGB);

  await git(root, ["add", "."]);
  await git(root, ["commit", "-m", "Initial example #1"], { env: commitDateEnv(BASE_COMMIT_DATE) });
  const base = (await git(root, ["rev-parse", "HEAD"])).trim();

  await writeFile(join(root, "src/app.ts"), appFile("beta", SECRET_ADD), "utf8");
  await git(root, ["mv", "src/util.ts", "src/helpers.ts"]);
  await writeFile(
    join(root, "src/helpers.ts"),
    [
      'export const label = "helpers";',
      "export function help(): number {",
      "  return 1;",
      "}",
      "export function keep(): string {",
      '  return "stable-for-rename-detection";',
      "}",
      "",
    ].join("\n"),
    "utf8",
  );
  await writeFile(join(root, "src/types.ts"), "export type Id = string | number;\n", "utf8");
  await mkdir(join(root, "lib"), { recursive: true });
  await git(root, ["mv", "src/keep.ts", "lib/keep.ts"]);
  await writeFile(join(root, "src/beta.copy.ts"), "export const other = 1;\n", "utf8");
  await writeFile(
    join(root, "src/alpha.ts"),
    "export const stay = 1;\nexport const tail = 1;\n",
    "utf8",
  );
  await writeFile(
    join(root, "src/beta.ts"),
    `export const other = 1;\n${MOVED_BLOCK}\nexport const added = true;\n`,
    "utf8",
  );
  await writeFile(
    join(root, "src/app.test.ts"),
    'import { name } from "./app.ts";\n\ntest("name", () => {\n  if (name !== "beta") throw new Error("fail");\n});\n',
    "utf8",
  );
  await writeFile(join(root, "README.md"), "# Example\n\nHead readme with more detail.\n", "utf8");
  await writeFile(join(root, "assets/dot.bin"), Buffer.from([0x00, 0x01, 0x02, 0x03, 0xfe]));
  await git(root, ["rm", "-q", "src/legacy.ts"]);
  await writeFile(join(root, "docs/guide.md"), GUIDE_HEAD, "utf8");
  await writeImages(root, "head", IMAGE_HEAD_RGB);

  await git(root, ["add", "-A"]);
  await git(root, ["commit", "-m", "Split app hunks, rename util, widen Id"], {
    env: commitDateEnv(HEAD_COMMIT_DATE),
  });
  const head = (await git(root, ["rev-parse", "HEAD"])).trim();
  return { root, base, head };
}

function commitDateEnv(iso: string): NodeJS.ProcessEnv {
  return {
    GIT_AUTHOR_DATE: iso,
    GIT_COMMITTER_DATE: iso,
    GIT_AUTHOR_NAME: "Comprehende Fixture",
    GIT_AUTHOR_EMAIL: "comprehende@example.com",
    GIT_COMMITTER_NAME: "Comprehende Fixture",
    GIT_COMMITTER_EMAIL: "comprehende@example.com",
  };
}

async function writeImages(
  root: string,
  side: "base" | "head",
  rgb: readonly [number, number, number],
): Promise<void> {
  for (const [path, sizes] of Object.entries(EXAMPLE_IMAGES)) {
    await writeFile(join(root, path), solidPng(sizes[side], rgb));
  }
}

function solidPng([width, height]: Size, [r, g, b]: readonly [number, number, number]): Buffer {
  return encodePng(width, height, () => [r, g, b, 255]);
}

/** 100 lines, so the hunk at the end runs from line 97 to 101 and its numbers gain a digit. */
function appFile(name: string, marker: string): string {
  const lines = [
    `export const name = "${name}";`,
    "export function start(): string {",
    "  return name;",
    "}",
    `const marker = "${marker}";`,
    "export function unusedMarker(): string {",
    "  return marker;",
    "}",
    "export function midA(): number { return 1; }",
    "export function midB(): number { return 2; }",
    "export function midC(): number { return 3; }",
    "export function midD(): number { return 4; }",
    "export function midE(): number { return 5; }",
    "export function midF(): number { return 6; }",
    "export function midG(): number { return 7; }",
    "export function midH(): number { return 8; }",
    "export function midI(): number { return 9; }",
    "export function midJ(): number { return 10; }",
    ...Array.from(
      { length: 80 },
      (_, i) => `export const pad${String(i).padStart(2, "0")} = ${i};`,
    ),
    "export function end(): string {",
    `  return "${name}-end";`,
    "}",
    "",
  ];
  return lines.join("\n");
}
