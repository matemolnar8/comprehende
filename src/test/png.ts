import { PNG } from "pngjs";

export type DecodedPng = { width: number; height: number; rgba: Buffer };

export function encodePng(
  width: number,
  height: number,
  rgba: (x: number, y: number) => readonly [number, number, number, number],
): Buffer {
  const png = new PNG({ width, height });
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const [r, g, b, a] = rgba(x, y);
      const offset = (y * width + x) * 4;
      png.data[offset] = r;
      png.data[offset + 1] = g;
      png.data[offset + 2] = b;
      png.data[offset + 3] = a;
    }
  }
  // Match Node's default zlib deflate settings with no scanline filtering so fixture repo commit SHAs stay deterministic.
  return PNG.sync.write(png, {
    colorType: 6,
    filterType: 0,
    deflateLevel: -1,
    deflateStrategy: 0,
  });
}

/** Reads 8-bit RGB or RGBA PNGs without interlacing: what `encodePng` and Playwright write. */
export function decodePng(png: Buffer): DecodedPng {
  const { width, height, data } = PNG.sync.read(png);
  return { width, height, rgba: data };
}
