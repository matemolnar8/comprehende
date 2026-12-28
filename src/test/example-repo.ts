import { rmSync } from "node:fs";
import { cp, mkdir, mkdtemp } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { git } from "../git/exec.ts";
import { commitRepo, initEmptyRepo, writeRepoFiles } from "./init-repo.ts";
import { encodePng } from "./png.ts";

export const SECRET_ADD = "UNIQUE_ADDED_LINE_CONTENT_7f3a";
export const SECRET_DEL = "UNIQUE_REMOVED_LINE_CONTENT_9c1b";

type Size = readonly [width: number, height: number];
type Rgb = readonly [red: number, green: number, blue: number];

const utilFile = (label: string) =>
  `export const label = "${label}";\nexport function help(): number {\n  return 1;\n}\nexport function keep(): string {\n  return "stable-for-rename-detection";\n}\n`;

const MOVED_BLOCK =
  'export function movedBlock(): number {\n  const value = 42;\n  const label = "relocated-body-text";\n  return value + label.length;\n}';

/** Plain PNGs, not Git LFS pointers. Base is green and head is blue, so a stray head pixel shows. */
export const EXAMPLE_IMAGES = {
  "images/taller.png": { base: [120, 60], head: [120, 120] },
  "images/wider.png": { base: [60, 60], head: [120, 60] },
  "images/smaller.png": { base: [160, 90], head: [80, 45] },
} as const satisfies Record<string, { base: Size; head: Size }>;

export const IMAGE_BASE_RGB = [26, 127, 55] as const satisfies Rgb;
export const IMAGE_HEAD_RGB = [61, 79, 216] as const satisfies Rgb;

/** A Markdown file whose change adds HTML and two images: one this change adds pixels to, one it leaves alone. */
const GUIDE_HEAD = `# Guide\n\nStart the app with \`start()\`.\n\n<details>\n<summary>Why beta</summary>\n\nThe ticket asks for the **beta** name.\n\n</details>\n\n![Taller shot](../images/taller.png)\n\n![Architecture](../images/arch.png)\n`;

export const EXAMPLE_TEMPLATE_PARENT_ENV = "COMPREHENDE_EXAMPLE_TEMPLATE_PARENT";

export type ExampleRepo = { root: string; base: string; head: string };

let templateRepo: Promise<ExampleRepo> | undefined;

async function buildExampleRepo(root: string): Promise<ExampleRepo> {
  await initEmptyRepo(root);

  await writeRepoFiles(root, {
    "src/app.ts": appFile("alpha", SECRET_DEL),
    "src/util.ts": utilFile("util"),
    "src/types.ts": "export type Id = string;\n",
    "src/keep.ts": "export const kept = 1;\nexport const still = 2;\n",
    "src/alpha.ts": `export const stay = 1;\n${MOVED_BLOCK}\nexport const tail = 1;\n`,
    "src/beta.ts": "export const other = 1;\n",
    "README.md": "# Example\n\nBase readme.\n",
    "assets/dot.bin": Buffer.from([0x00, 0x01, 0x02, 0x03, 0xff]),
    "src/legacy.ts": "export const legacy = 1;\nexport const old = 2;\n",
    "docs/guide.md": "# Guide\n\nStart the app with `start()`.\n",
    "images/arch.png": solidPng([90, 60], [90, 96, 108]),
    ...imageMap("base", IMAGE_BASE_RGB),
  });
  const base = await commitRepo(root, "Initial example #1", commitEnv("2026-01-15T12:00:00Z"));

  await git(root, ["mv", "src/util.ts", "src/helpers.ts"]);
  await mkdir(join(root, "lib"), { recursive: true });
  await git(root, ["mv", "src/keep.ts", "lib/keep.ts"]);
  await git(root, ["rm", "-q", "src/legacy.ts"]);

  await writeRepoFiles(root, {
    "src/app.ts": appFile("beta", SECRET_ADD),
    "src/helpers.ts": utilFile("helpers"),
    "src/types.ts": "export type Id = string | number;\n",
    "src/beta.copy.ts": "export const other = 1;\n",
    "src/alpha.ts": "export const stay = 1;\nexport const tail = 1;\n",
    "src/beta.ts": `export const other = 1;\n${MOVED_BLOCK}\nexport const added = true;\n`,
    "src/app.test.ts":
      'import { name } from "./app.ts";\n\ntest("name", () => {\n  if (name !== "beta") throw new Error("fail");\n});\n',
    "README.md": "# Example\n\nHead readme with more detail.\n",
    "assets/dot.bin": Buffer.from([0x00, 0x01, 0x02, 0x03, 0xfe]),
    "docs/guide.md": GUIDE_HEAD,
    ...imageMap("head", IMAGE_HEAD_RGB),
  });
  const head = await commitRepo(
    root,
    "Split app hunks, rename util, widen Id",
    commitEnv("2026-01-16T12:00:00Z"),
  );

  return { root, base, head };
}

function getTemplateRepo(): Promise<ExampleRepo> {
  if (templateRepo === undefined) {
    templateRepo = (async () => {
      const managedParent = process.env[EXAMPLE_TEMPLATE_PARENT_ENV];
      const dir =
        managedParent !== undefined
          ? await mkdtemp(join(managedParent, "worker-"))
          : await mkdtemp(join(tmpdir(), "comprehende-example-template-"));
      try {
        const built = await buildExampleRepo(dir);
        if (managedParent === undefined) {
          process.once("exit", () => {
            try {
              rmSync(dir, { recursive: true, force: true });
            } catch {
              // Best-effort cleanup for standalone script callers on exit.
            }
          });
        }
        return built;
      } catch (error) {
        try {
          rmSync(dir, { recursive: true, force: true });
        } catch {
          // Preserve the build failure.
        }
        throw error;
      }
    })().catch((error: unknown) => {
      templateRepo = undefined;
      throw error;
    });
  }
  return templateRepo;
}

/**
 * Create a fresh, independent copy of the deterministic example git repo in an empty `root`.
 * Built once per worker process and copied on disk to avoid spawning git subprocesses per test.
 */
export async function createExampleRepo(root: string): Promise<ExampleRepo> {
  const template = await getTemplateRepo();
  await mkdir(root, { recursive: true });
  await cp(template.root, root, { recursive: true });
  return { root, base: template.base, head: template.head };
}

function commitEnv(isoDate: string): NodeJS.ProcessEnv {
  return {
    GIT_AUTHOR_DATE: isoDate,
    GIT_COMMITTER_DATE: isoDate,
    GIT_AUTHOR_NAME: "Comprehende Fixture",
    GIT_AUTHOR_EMAIL: "comprehende@example.com",
    GIT_COMMITTER_NAME: "Comprehende Fixture",
    GIT_COMMITTER_EMAIL: "comprehende@example.com",
  };
}

function solidPng([width, height]: Size, [red, green, blue]: Rgb): Buffer {
  return encodePng(width, height, () => [red, green, blue, 255]);
}

function imageMap(side: "base" | "head", rgb: Rgb): Record<string, Buffer> {
  return Object.fromEntries(
    Object.entries(EXAMPLE_IMAGES).map(([path, sizes]) => [path, solidPng(sizes[side], rgb)]),
  );
}

/** 100 lines, so the hunk at the end runs from line 97 to 101 and its numbers gain a digit. */
function appFile(name: string, marker: string): string {
  const mids = Array.from(
    { length: 10 },
    (_, index) =>
      `export function mid${String.fromCharCode(65 + index)}(): number { return ${index + 1}; }`,
  );
  const pads = Array.from(
    { length: 80 },
    (_, index) => `export const pad${String(index).padStart(2, "0")} = ${index};`,
  );

  return [
    `export const name = "${name}";`,
    "export function start(): string {",
    "  return name;",
    "}",
    `const marker = "${marker}";`,
    "export function unusedMarker(): string {",
    "  return marker;",
    "}",
    ...mids,
    ...pads,
    "export function end(): string {",
    `  return "${name}-end";`,
    "}",
    "",
  ].join("\n");
}
