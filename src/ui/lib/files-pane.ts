import { readKey, removeKey, writeKey } from "./storage.ts";

export const FILES_PANE_RATIO_KEY = "comprehende.files-pane-ratio";

/** Matches `FileList`'s `min-h-32` (8rem). */
export const MIN_FILES_PX = 128;
/** Keeps the group kicker and title readable while the file list expands. */
export const MIN_BRIEF_PX = 96;
/** Minimum draggable travel required before showing the resize handle. */
export const MIN_RESIZE_RANGE_PX = 8;
/** One ArrowUp / ArrowDown step as a fraction of the column height. */
export const FILES_PANE_KEY_STEP = 0.05;
/** One PageUp / PageDown step as a fraction of the column height. */
export const FILES_PANE_PAGE_STEP = 0.15;

export type FilesPaneMetrics = {
  /** Available max-height of the sticky aside column, in px. */
  columnMaxHeight: number;
  /** Natural (unconstrained) height of the brief content, in px. */
  briefContentHeight: number;
  /** Natural (unconstrained) height of the files section (header + all rows), in px. */
  filesContentHeight: number;
  /** Layout height consumed by the divider line itself, in px. */
  handleHeight?: number;
};

export type FilesPaneBounds = {
  availableHeight: number;
  minFilesPx: number;
  maxFilesPx: number;
  canResize: boolean;
};

/** Parses a persisted files-pane height ratio strictly inside `(0, 1)`. */
export function parseFilesPaneRatio(raw: string | null): number | null {
  if (raw === null || raw.trim() === "") return null;
  const parsed = Number(raw);
  if (!Number.isFinite(parsed) || parsed <= 0 || parsed >= 1) return null;
  return parsed;
}

export function readStoredFilesPaneRatio(): number | null {
  try {
    return parseFilesPaneRatio(readKey(localStorage, FILES_PANE_RATIO_KEY));
  } catch {
    return null;
  }
}

export function writeStoredFilesPaneRatio(ratio: number | null): void {
  try {
    if (ratio === null) {
      removeKey(localStorage, FILES_PANE_RATIO_KEY);
      return;
    }
    writeKey(localStorage, FILES_PANE_RATIO_KEY, ratio.toFixed(4));
  } catch {
    // storage access blocked (private mode / sandboxed iframe)
  }
}

/**
 * Computes the usable height range for the files pane in the wide sticky column.
 * `minFilesPx` equals the automatic content-fitted height (never forcing empty space in the brief),
 * and `maxFilesPx` never exceeds the natural height of the files list (never forcing empty space below the last file).
 */
export function filesPaneBounds(metrics: FilesPaneMetrics): FilesPaneBounds {
  const handleHeight = Math.max(0, finiteNonNegative(metrics.handleHeight ?? 1));
  const columnMaxHeight = finiteNonNegative(metrics.columnMaxHeight);
  const briefContentHeight = finiteNonNegative(metrics.briefContentHeight);
  const filesContentHeight = finiteNonNegative(metrics.filesContentHeight);
  const availableHeight = Math.max(0, columnMaxHeight - handleHeight);

  if (availableHeight <= 0 || filesContentHeight <= 0) {
    return { availableHeight, minFilesPx: 0, maxFilesPx: 0, canResize: false };
  }

  const floorFilesPx = Math.min(MIN_FILES_PX, filesContentHeight, availableHeight);
  const minFilesPx = Math.min(
    filesContentHeight,
    Math.max(floorFilesPx, availableHeight - briefContentHeight),
  );
  const floorBriefPx = Math.min(MIN_BRIEF_PX, briefContentHeight);
  const maxFilesPx = Math.max(
    minFilesPx,
    Math.min(filesContentHeight, availableHeight - floorBriefPx),
  );

  return {
    availableHeight,
    minFilesPx,
    maxFilesPx,
    canResize: maxFilesPx - minFilesPx >= MIN_RESIZE_RANGE_PX,
  };
}

/** Resolves a stored ratio into a clamped pixel height, or `null` when automatic sizing applies. */
export function resolveFilesHeightPx(
  storedRatio: number | null,
  bounds: FilesPaneBounds,
): number | null {
  if (storedRatio === null || !bounds.canResize) return null;
  const desired = storedRatio * bounds.availableHeight;
  return clamp(desired, bounds.minFilesPx, bounds.maxFilesPx);
}

/**
 * Converts a target files height back to a storable ratio.
 * Reaching `minFilesPx` returns `null` so dragging all the way back down restores automatic sizing.
 */
export function ratioForFilesHeightPx(
  targetFilesPx: number,
  bounds: FilesPaneBounds,
): number | null {
  if (!bounds.canResize || bounds.availableHeight <= 0) return null;
  const clamped = clamp(targetFilesPx, bounds.minFilesPx, bounds.maxFilesPx);
  if (clamped <= bounds.minFilesPx + 0.5) return null;
  const ratio = clamped / bounds.availableHeight;
  return ratio > 0 && ratio < 1 ? ratio : null;
}

export const FILES_PANE_RESIZE_KEYS = new Set([
  "ArrowUp",
  "ArrowDown",
  "PageUp",
  "PageDown",
  "End",
  "Home",
  "Enter",
]);

/**
 * Keyboard handler for the horizontal separator.
 * Returns `undefined` when the key is unrelated, `null` to reset to automatic sizing,
 * or a ratio in `(0, 1)` for the new files pane height.
 */
export function nextFilesPaneRatioForKey(
  key: string,
  currentFilesPx: number,
  bounds: FilesPaneBounds,
): number | null | undefined {
  if (!bounds.canResize || bounds.availableHeight <= 0) return undefined;
  const stepPx = bounds.availableHeight * FILES_PANE_KEY_STEP;
  const pagePx = bounds.availableHeight * FILES_PANE_PAGE_STEP;
  switch (key) {
    case "ArrowUp":
      return ratioForFilesHeightPx(currentFilesPx + stepPx, bounds);
    case "ArrowDown":
      return ratioForFilesHeightPx(currentFilesPx - stepPx, bounds);
    case "PageUp":
      return ratioForFilesHeightPx(currentFilesPx + pagePx, bounds);
    case "PageDown":
      return ratioForFilesHeightPx(currentFilesPx - pagePx, bounds);
    case "End":
      return ratioForFilesHeightPx(bounds.maxFilesPx, bounds);
    case "Home":
    case "Enter":
      return null;
    default:
      return undefined;
  }
}

export function sameFilesPaneBounds(a: FilesPaneBounds, b: FilesPaneBounds): boolean {
  return (
    a.canResize === b.canResize &&
    Math.round(a.availableHeight) === Math.round(b.availableHeight) &&
    Math.round(a.minFilesPx) === Math.round(b.minFilesPx) &&
    Math.round(a.maxFilesPx) === Math.round(b.maxFilesPx)
  );
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

function finiteNonNegative(value: number): number {
  return Number.isFinite(value) && value > 0 ? value : 0;
}
