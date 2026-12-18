import assert from "node:assert/strict";
import fc from "fast-check";
import { describe, it } from "vite-plus/test";
import {
  filesPaneBounds,
  MIN_BRIEF_PX,
  MIN_FILES_PX,
  MIN_RESIZE_RANGE_PX,
  nextFilesPaneRatioForKey,
  parseFilesPaneRatio,
  ratioForFilesHeightPx,
  resolveFilesHeightPx,
} from "./files-pane.ts";

describe("parseFilesPaneRatio", () => {
  it("accepts finite ratios strictly between 0 and 1", () => {
    assert.equal(parseFilesPaneRatio("0.5"), 0.5);
    assert.equal(parseFilesPaneRatio("0.1234"), 0.1234);
    assert.equal(parseFilesPaneRatio(" 0.75 "), 0.75);
  });

  it("rejects null, empty, out-of-range, and malformed strings", () => {
    for (const bad of [null, "", "   ", "0", "1", "-0.2", "1.5", "NaN", "Infinity", "abc"]) {
      assert.equal(parseFilesPaneRatio(bad), null, `expected null for ${String(bad)}`);
    }
  });
});

describe("filesPaneBounds", () => {
  it("disables resizing when brief and files already fit without overflow", () => {
    const bounds = filesPaneBounds({
      columnMaxHeight: 788,
      briefContentHeight: 320,
      filesContentHeight: 190,
    });
    assert.equal(bounds.canResize, false);
    assert.equal(bounds.minFilesPx, 190);
    assert.equal(bounds.maxFilesPx, 190);
  });

  it("gives a full travel range for a tall brief and many files", () => {
    const bounds = filesPaneBounds({
      columnMaxHeight: 801,
      briefContentHeight: 700,
      filesContentHeight: 1800,
    });
    assert.equal(bounds.availableHeight, 800);
    assert.equal(bounds.minFilesPx, MIN_FILES_PX);
    assert.equal(bounds.maxFilesPx, 800 - MIN_BRIEF_PX);
    assert.equal(bounds.canResize, true);
  });

  it("caps maxFilesPx at natural files height so small-file groups leave no blank space", () => {
    const bounds = filesPaneBounds({
      columnMaxHeight: 801,
      briefContentHeight: 650,
      filesContentHeight: 200,
    });
    assert.equal(bounds.minFilesPx, 150);
    assert.equal(bounds.maxFilesPx, 200);
    assert.equal(bounds.canResize, true);
  });

  it("starts minFilesPx at the free space left by a short brief", () => {
    const bounds = filesPaneBounds({
      columnMaxHeight: 801,
      briefContentHeight: 350,
      filesContentHeight: 800,
    });
    assert.equal(bounds.minFilesPx, 450);
    assert.equal(bounds.maxFilesPx, 800 - MIN_BRIEF_PX);
    assert.equal(bounds.canResize, true);
  });

  it("disables resizing on very short viewports with no room to move", () => {
    const bounds = filesPaneBounds({
      columnMaxHeight: 200,
      briefContentHeight: 500,
      filesContentHeight: 800,
    });
    assert.equal(bounds.canResize, false);
  });

  it("holds ordering and non-negative invariants for arbitrary metrics", () => {
    fc.assert(
      fc.property(
        fc.double({ min: -100, max: 3000, noNaN: false }),
        fc.double({ min: -100, max: 3000, noNaN: false }),
        fc.double({ min: -100, max: 3000, noNaN: false }),
        fc.double({ min: -10, max: 40, noNaN: false }),
        (columnMaxHeight, briefContentHeight, filesContentHeight, handleHeight) => {
          const bounds = filesPaneBounds({
            columnMaxHeight,
            briefContentHeight,
            filesContentHeight,
            handleHeight,
          });
          assert.ok(bounds.availableHeight >= 0);
          assert.ok(bounds.minFilesPx >= 0);
          assert.ok(bounds.minFilesPx <= bounds.maxFilesPx);
          assert.ok(bounds.maxFilesPx <= bounds.availableHeight + 1e-9);
          if (Number.isFinite(filesContentHeight) && filesContentHeight > 0) {
            assert.ok(bounds.maxFilesPx <= filesContentHeight + 1e-9);
          }
          assert.equal(
            bounds.canResize,
            bounds.maxFilesPx - bounds.minFilesPx >= MIN_RESIZE_RANGE_PX,
          );
        },
      ),
    );
  });
});

describe("resolveFilesHeightPx and ratioForFilesHeightPx", () => {
  const tallBounds = filesPaneBounds({
    columnMaxHeight: 801,
    briefContentHeight: 700,
    filesContentHeight: 1800,
  });

  it("returns null when no ratio is stored or resizing is disabled", () => {
    assert.equal(resolveFilesHeightPx(null, tallBounds), null);
    const fixed = filesPaneBounds({
      columnMaxHeight: 788,
      briefContentHeight: 300,
      filesContentHeight: 180,
    });
    assert.equal(resolveFilesHeightPx(0.6, fixed), null);
  });

  it("clamps a persisted high ratio down to natural files height on a 3-file group", () => {
    const threeFiles = filesPaneBounds({
      columnMaxHeight: 801,
      briefContentHeight: 650,
      filesContentHeight: 200,
    });
    assert.equal(resolveFilesHeightPx(0.7, threeFiles), 200);
  });

  it("clears the ratio when dragged back to minFilesPx (auto)", () => {
    assert.equal(ratioForFilesHeightPx(tallBounds.minFilesPx, tallBounds), null);
    assert.equal(ratioForFilesHeightPx(0, tallBounds), null);
  });

  it("round-trips any height in (minFilesPx, maxFilesPx] back to the same clamped pixel height", () => {
    fc.assert(
      fc.property(
        fc.integer({ min: 300, max: 2000 }),
        fc.integer({ min: 150, max: 2000 }),
        fc.integer({ min: 200, max: 3000 }),
        fc.double({ min: 0, max: 3000, noNaN: true }),
        (columnMaxHeight, briefContentHeight, filesContentHeight, targetPx) => {
          const bounds = filesPaneBounds({
            columnMaxHeight,
            briefContentHeight,
            filesContentHeight,
          });
          const ratio = ratioForFilesHeightPx(targetPx, bounds);
          if (ratio === null) {
            assert.ok(!bounds.canResize || targetPx <= bounds.minFilesPx + 0.5);
            return;
          }
          assert.ok(ratio > 0 && ratio < 1);
          const resolved = resolveFilesHeightPx(ratio, bounds);
          assert.notEqual(resolved, null);
          assert.ok(resolved! >= bounds.minFilesPx - 1e-6);
          assert.ok(resolved! <= bounds.maxFilesPx + 1e-6);
          const expected = Math.min(bounds.maxFilesPx, Math.max(bounds.minFilesPx, targetPx));
          assert.ok(Math.abs(resolved! - expected) < 1e-6);
        },
      ),
    );
  });
});

describe("nextFilesPaneRatioForKey", () => {
  const bounds = filesPaneBounds({
    columnMaxHeight: 801,
    briefContentHeight: 700,
    filesContentHeight: 1800,
  });

  it("steps up and down with arrows and page keys", () => {
    const up = nextFilesPaneRatioForKey("ArrowUp", 200, bounds);
    assert.equal(resolveFilesHeightPx(up!, bounds), 240);

    const down = nextFilesPaneRatioForKey("ArrowDown", 240, bounds);
    assert.equal(resolveFilesHeightPx(down!, bounds), 200);

    const pageUp = nextFilesPaneRatioForKey("PageUp", 200, bounds);
    assert.equal(resolveFilesHeightPx(pageUp!, bounds), 320);

    const pageDown = nextFilesPaneRatioForKey("PageDown", 320, bounds);
    assert.equal(resolveFilesHeightPx(pageDown!, bounds), 200);
  });

  it("jumps to max on End, resets to auto on Home/Enter, and ignores other keys", () => {
    const end = nextFilesPaneRatioForKey("End", 200, bounds);
    assert.equal(resolveFilesHeightPx(end!, bounds), bounds.maxFilesPx);

    assert.equal(nextFilesPaneRatioForKey("Home", 500, bounds), null);
    assert.equal(nextFilesPaneRatioForKey("Enter", 500, bounds), null);
    assert.equal(nextFilesPaneRatioForKey("j", 500, bounds), undefined);
  });
});
