import { useCallback, useEffect, useState, useSyncExternalStore, type RefObject } from "react";
import PixelDiffWorker from "./pixel-diff.worker.ts?worker";
import type {
  PixelDiffInput,
  PixelDiffReply,
  PixelDiffRequest,
  PixelDiffResult,
} from "./pixel-diff.worker.ts";

export type { PixelDiffResult };
/** How much a card wants its images: on the screen, close to it, or some time later. */
export type Priority = "visible" | "near" | "background";
/** Fit grows or shrinks the image to the card. Actual shows each source pixel as one CSS pixel. */
export type ImageZoom = "fit" | "actual";
export type ImageStageSize = { width: number; height: number; scale: number };
export type LoadedImage = {
  /** The network URL it came from. */
  url: string;
  /** An object URL: showing the image again never goes back to the network. */
  src: string;
  /** For the pixel diff worker, so it does not fetch the image again. */
  file: Blob;
  width: number;
  height: number;
};
/** Undefined while the image is not loaded yet. */
export type ImageState = LoadedImage | "error" | undefined;

type Want = { rank: number; seq: number };
type Entry = {
  url: string;
  state: ImageState;
  stale: boolean;
  wants: Set<Want>;
  listeners: Set<() => void>;
  loading?: { abort: AbortController; rank: number };
};

// A link fills faster with a few images at once than with many: each one arrives sooner, and the
// browser keeps a connection free for the rest of the page. One more slot fills the rest of the
// group in the background, one image at a time.
const FOREGROUND_SLOTS = 4;
const BACKGROUND_SLOTS = 1;
const RANK: Record<Priority, number> = { visible: 0, near: 1, background: 2 };
const entries = new Map<string, Entry>();
let nextSeq = 0;
let scheduled = false;

const entryFor = (url: string): Entry => {
  let entry = entries.get(url);
  if (!entry) {
    entry = { url, state: undefined, stale: false, wants: new Set(), listeners: new Set() };
    entries.set(url, entry);
  }
  return entry;
};

// Wants change in bursts (a card's old want goes, its new one comes), so look once after a burst.
const schedule = () => {
  if (scheduled) return;
  scheduled = true;
  queueMicrotask(() => {
    scheduled = false;
    pumpImages();
  });
};

/** Marks cached images stale and clears pixel diffs so active views revalidate against the host. */
export function invalidateImages(): void {
  diffQueue.length = 0;
  for (const result of diffCache.values()) result.bitmap.close();
  diffCache.clear();

  const toRevoke: string[] = [];
  for (const [url, entry] of entries) {
    entry.loading?.abort.abort();
    entry.loading = undefined;
    if (entry.wants.size === 0 && entry.listeners.size === 0) {
      if (typeof entry.state === "object") toRevoke.push(entry.state.src);
      entries.delete(url);
    } else {
      // Keep loaded pixels visible while revalidating so Refresh does not blank or collapse images.
      if (entry.state === "error") {
        entry.state = undefined;
        for (const listener of entry.listeners) listener();
      }
      entry.stale = true;
    }
  }
  if (toRevoke.length > 0) {
    setTimeout(() => {
      for (const src of toRevoke) URL.revokeObjectURL(src);
    }, 0);
  }
  schedule();
}

export function useImage(url: string | undefined, priority: Priority): ImageState {
  const subscribe = useCallback(
    (listener: () => void) => {
      if (url === undefined) return () => {};
      const { listeners } = entryFor(url);
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    [url],
  );
  const state = useSyncExternalStore(subscribe, () =>
    url === undefined ? undefined : entries.get(url)?.state,
  );
  useEffect(() => {
    if (url === undefined) return;
    const entry = entryFor(url);
    const want: Want = { rank: RANK[priority], seq: nextSeq++ };
    entry.wants.add(want);
    schedule();
    return () => {
      entry.wants.delete(want);
      schedule();
    };
  }, [priority, url]);
  return state;
}

function pumpImages(): void {
  const active: { entry: Entry; rank: number; seq: number }[] = [];
  for (const entry of entries.values()) {
    let best: Want | undefined;
    for (const want of entry.wants) {
      if (!best || want.rank < best.rank || (want.rank === best.rank && want.seq > best.seq)) {
        best = want;
      }
    }
    if (!best) {
      entry.loading?.abort.abort();
      entry.loading = undefined;
      // Nobody shows it now, so the next card that does may try an image that failed again.
      if (entry.state === "error") entry.state = undefined;
      continue;
    }
    if (entry.state === undefined || entry.stale) active.push({ entry, ...best });
  }
  // Oldest first: page order on the first render, and while a scroll runs, the cards that came
  // into range first, which are the closest to the screen.
  active.sort((a, b) => a.rank - b.rank || a.seq - b.seq);
  const first = active[0];
  if (first === undefined) return;
  // The best rank still missing anywhere. Only foreground ranks take FOREGROUND_SLOTS; background waits.
  const top = first.rank;
  const keep = new Set(
    active
      .filter((item) => item.rank < RANK.background || top === RANK.background)
      .slice(0, top < RANK.background ? FOREGROUND_SLOTS : BACKGROUND_SLOTS)
      .map((item) => item.entry),
  );
  for (const { entry } of active) {
    if (entry.loading && !keep.has(entry)) {
      entry.loading.abort.abort();
      entry.loading = undefined;
    }
  }
  for (const entry of keep) {
    if (entry.loading) continue;
    const abort = new AbortController();
    const loading = { abort, rank: top };
    entry.loading = loading;
    const settle = (state: ImageState) => {
      const previous = entry.state;
      entry.loading = undefined;
      entry.stale = false;
      entry.state = state;
      for (const listener of entry.listeners) listener();
      if (typeof previous === "object" && previous !== state) {
        setTimeout(() => URL.revokeObjectURL(previous.src), 0);
      }
      schedule();
    };
    loadImage(entry.url, abort.signal).then(
      (image) => {
        if (entry.loading === loading) {
          settle(image);
        } else {
          URL.revokeObjectURL(image.src);
        }
      },
      (cause: unknown) => {
        if (entry.loading !== loading) return;
        // Keep a loaded image visible on transient revalidation failures; still surface 404 when gone.
        if (typeof entry.state === "object" && !(cause instanceof MissingImageError)) {
          entry.loading = undefined;
          entry.stale = false;
          schedule();
          return;
        }
        settle("error");
      },
    );
  }
}

class MissingImageError extends Error {}

async function loadImage(url: string, signal: AbortSignal): Promise<LoadedImage> {
  const res = await fetch(url, { signal, cache: "no-cache" });
  if (!res.ok) {
    if (res.status === 404) throw new MissingImageError(`image ${res.status}`);
    throw new Error(`image ${res.status}`);
  }
  const file = await res.blob();
  const src = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error("image load failed"));
      el.src = src;
    });
    return { url, src, file, width: img.naturalWidth, height: img.naturalHeight };
  } catch (cause: unknown) {
    URL.revokeObjectURL(src);
    throw cause;
  }
}

// One and a half screens above and below, so pixels are ready before a card scrolls in.
const NEAR_MARGIN = "150% 0px";

export function useViewportPriority(target: RefObject<Element | null> | Element | null): Priority {
  const [visible, setVisible] = useState(false);
  const [near, setNear] = useState(false);
  useEffect(() => {
    const node = target !== null && "current" in target ? target.current : target;
    if (node === null) return;
    // The margin only grows the root, and a scroll container clips what lies past its edge.
    let root: Element | null = null;
    for (let parent = node.parentElement; parent !== null; parent = parent.parentElement) {
      if (/^(auto|scroll)$/.test(getComputedStyle(parent).overflowY)) {
        root = parent;
        break;
      }
    }
    const watch = (rootMargin: string, setFlag: (value: boolean) => void) => {
      const observer = new IntersectionObserver(
        (list) => {
          const latest = list.at(-1);
          if (latest !== undefined) setFlag(latest.isIntersecting);
        },
        { root, rootMargin },
      );
      observer.observe(node);
      return observer;
    };
    const observers = [watch("0px", setVisible), watch(NEAR_MARGIN, setNear)];
    return () => {
      for (const observer of observers) observer.disconnect();
    };
  }, [target]);
  if (visible) return "visible";
  return near ? "near" : "background";
}

/** Whole steps keep each source pixel a crisp square, so only they render pixelated. */
export const crispScale = (scale: number) => scale > 1 && Number.isInteger(scale);

/** Fit an image into a box. A small image grows up to `maxScale` (whole steps from 2× up). */
export function fitImageStage(
  naturalWidth: number,
  naturalHeight: number,
  maxWidth: number,
  maxHeight: number,
  maxScale = 1,
): ImageStageSize {
  if (naturalWidth <= 0 || naturalHeight <= 0 || maxWidth <= 0 || maxHeight <= 0) {
    return { width: 0, height: 0, scale: 1 };
  }
  const fit = Math.min(maxWidth / naturalWidth, maxHeight / naturalHeight);
  const grown = Math.min(maxScale, fit);
  let scale: number;
  if (fit < 1) {
    scale = fit;
  } else if (grown >= 2) {
    scale = Math.floor(grown);
  } else {
    scale = Math.max(1, grown);
  }
  return {
    width: Math.max(1, Math.round(naturalWidth * scale)),
    height: Math.max(1, Math.round(naturalHeight * scale)),
    scale,
  };
}

/** One pane of a two-column pair with `gap` pixels between the panes. */
export const fitTwoColumnStage = (
  naturalWidth: number,
  naturalHeight: number,
  hostWidth: number,
  maxHeight: number,
  gap = 1,
  maxScale = 1,
) =>
  fitImageStage(
    naturalWidth,
    naturalHeight,
    Math.floor(Math.max(0, hostWidth - gap) / 2),
    maxHeight,
    maxScale,
  );

export const stageScaleLabel = (scale: number) =>
  Math.abs(scale - 1) < 0.005 ? "actual size" : `shown at ${Math.round(scale * 100)}%`;

type DiffJob = {
  key: string;
  input: PixelDiffInput;
  done: (result: PixelDiffResult | null) => void;
  cancelled: boolean;
};

// A 2880 × 1800 diff holds about 20 MB, so only the latest dozen stay: about the cards near the screen.
const DIFF_CACHE_LIMIT = 12;

const diffCache = new Map<string, PixelDiffResult>();
const diffQueue: DiffJob[] = [];
let runningDiff: { id: number; job: DiffJob } | undefined;
let diffWorker: Worker | undefined;
let nextDiffId = 0;

/** A kept result, moved to the newest end so the oldest goes first. */
function takeKept(key: string): PixelDiffResult | undefined {
  const kept = diffCache.get(key);
  if (kept !== undefined) {
    diffCache.delete(key);
    diffCache.set(key, kept);
  }
  return kept;
}

export function queuePixelDiff(
  input: PixelDiffInput,
  done: (result: PixelDiffResult | null) => void,
): { cancel: () => void } {
  // Key by the per-load object URLs so a diff computed against a stale blob cannot match reloaded bytes.
  const key = `${input.oldImage.src}\n${input.newImage.src}\n${input.width}x${input.height}`;
  const kept = takeKept(key);
  if (kept !== undefined) {
    done(kept);
    return { cancel: () => {} };
  }
  const job: DiffJob = { key, input, done, cancelled: false };
  diffQueue.push(job);
  pumpDiff();
  return {
    cancel: () => {
      job.cancelled = true;
      const index = diffQueue.indexOf(job);
      if (index !== -1) diffQueue.splice(index, 1);
    },
  };
}

function pumpDiff(): void {
  if (runningDiff !== undefined) return;
  const job = diffQueue.shift();
  if (job === undefined) return;
  // A job asked again while the same pair ran: the first run left its result.
  const kept = takeKept(job.key);
  if (kept !== undefined) {
    try {
      job.done(kept);
    } finally {
      pumpDiff();
    }
    return;
  }
  const request: PixelDiffRequest = { id: nextDiffId++, input: job.input };
  runningDiff = { id: request.id, job };
  try {
    if (diffWorker === undefined) {
      diffWorker = new PixelDiffWorker();
      diffWorker.addEventListener("message", (event: MessageEvent<PixelDiffReply>) => {
        finishDiff(event.data.id, event.data.result);
      });
      diffWorker.addEventListener("error", (event) => {
        console.error(event);
        diffWorker?.terminate();
        diffWorker = undefined;
        if (runningDiff !== undefined) finishDiff(runningDiff.id, null);
      });
    }
    diffWorker.postMessage(request);
  } catch (cause: unknown) {
    console.error(cause);
    finishDiff(request.id, null);
  }
}

function finishDiff(id: number, result: PixelDiffResult | null): void {
  if (runningDiff?.id !== id) return;
  const { job } = runningDiff;
  runningDiff = undefined;
  if (result !== null) {
    diffCache.set(job.key, result);
    if (diffCache.size > DIFF_CACHE_LIMIT) {
      const oldest = diffCache.keys().next().value;
      if (oldest !== undefined) {
        // The canvas that drew it holds its own copy.
        diffCache.get(oldest)?.bitmap.close();
        diffCache.delete(oldest);
      }
    }
  }
  try {
    if (!job.cancelled) job.done(result);
  } finally {
    pumpDiff();
  }
}
