import { basename } from "./types.ts";

export const IMAGE_EXTENSIONS = [
  "png",
  "jpg",
  "jpeg",
  "gif",
  "webp",
  "bmp",
  "avif",
  "ico",
] as const;

export const LFS_POINTER_VERSION = "version https://git-lfs.github.com/spec/v1";

export const IMAGE_MEDIA_TYPES: Record<(typeof IMAGE_EXTENSIONS)[number], string> = {
  png: "image/png",
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  gif: "image/gif",
  webp: "image/webp",
  bmp: "image/bmp",
  avif: "image/avif",
  ico: "image/x-icon",
};

export function imageExtension(path: string): (typeof IMAGE_EXTENSIONS)[number] | undefined {
  const name = basename(path);
  const dot = name.lastIndexOf(".");
  if (dot <= 0) return undefined;
  const ext = name.slice(dot + 1).toLowerCase();
  if (!Object.hasOwn(IMAGE_MEDIA_TYPES, ext)) return undefined;
  return ext as (typeof IMAGE_EXTENSIONS)[number];
}

export const isImagePath = (path: string) => imageExtension(path) !== undefined;

export function imageMediaType(path: string): string {
  const ext = imageExtension(path);
  return ext ? IMAGE_MEDIA_TYPES[ext] : "application/octet-stream";
}

export type PixelDiffStats = { pixels: Uint8ClampedArray; changed: number; total: number };
export type PixelDiff = PixelDiffStats;

const UNCHANGED_KEEP = 0.35;
const THRESHOLD = 8;

function changedPixelRgb(oldAlpha: number, newAlpha: number): readonly [number, number, number] {
  if (oldAlpha === 0 && newAlpha > 0) return [26, 127, 55];
  if (newAlpha === 0 && oldAlpha > 0) return [207, 34, 46];
  return [200, 40, 160];
}

/** Paint a same-size RGBA pair. Unchanged pixels go gray; changed pixels go magenta. */
export function diffRgba(
  oldPx: Uint8ClampedArray,
  newPx: Uint8ClampedArray,
  width: number,
  height: number,
  threshold = THRESHOLD,
): PixelDiffStats {
  const total = width * height;
  const pixels = new Uint8ClampedArray(total * 4);
  let changed = 0;

  for (let i = 0; i < total; i++) {
    const offset = i * 4;
    const oldR = oldPx[offset] ?? 0;
    const oldG = oldPx[offset + 1] ?? 0;
    const oldB = oldPx[offset + 2] ?? 0;
    const oldA = oldPx[offset + 3] ?? 0;

    const newR = newPx[offset] ?? 0;
    const newG = newPx[offset + 1] ?? 0;
    const newB = newPx[offset + 2] ?? 0;
    const newA = newPx[offset + 3] ?? 0;

    const delta = Math.max(
      Math.abs(oldR - newR),
      Math.abs(oldG - newG),
      Math.abs(oldB - newB),
      Math.abs(oldA - newA),
    );

    if ((oldA === 0 && newA === 0) || delta <= threshold) {
      const luma = Math.round(
        Math.round(0.2126 * newR + 0.7152 * newG + 0.0722 * newB) * UNCHANGED_KEEP,
      );
      pixels.set([luma, luma, luma, 255], offset);
    } else {
      changed++;
      const [red, green, blue] = changedPixelRgb(oldA, newA);
      pixels.set([red, green, blue, 255], offset);
    }
  }

  return { pixels, changed, total };
}
