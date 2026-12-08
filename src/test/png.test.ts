import assert from "node:assert/strict";
import { describe, it } from "vite-plus/test";
import { decodePng, encodePng } from "./png.ts";

describe("decodePng", () => {
  it("reads back the pixels encodePng wrote", () => {
    const png = encodePng(3, 2, (x, y) => [x * 80, y * 120, 7, 255 - x]);
    const decoded = decodePng(png);
    assert.equal(decoded.width, 3);
    assert.equal(decoded.height, 2);
    assert.deepEqual([...decoded.rgba.subarray(4 * 5, 4 * 6)], [160, 120, 7, 253]);
  });
});
