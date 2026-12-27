import {
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  useSyncExternalStore,
  type ComponentProps,
  type ReactNode,
} from "react";
import { ChevronsLeftRightIcon } from "lucide-react";
import { resourceHref, type FileStatus } from "../api.ts";
import {
  crispScale,
  fitImageStage,
  fitTwoColumnStage,
  queuePixelDiff,
  stageScaleLabel,
  useImage,
  useViewportPriority,
  type ImageStageSize,
  type ImageState,
  type ImageZoom,
  type LoadedImage,
} from "../lib/image-loader.ts";
import { Segmented, SegmentedItem } from "@/components/ui/segmented.tsx";
import { Tip } from "@/components/ui/tooltip.tsx";
import { cn } from "@/lib/utils.ts";

type ImageMode = "side-by-side" | "slider" | "diff";

const PAD = 12;
// A small image grows to fill the card, at most to twice its size.
const MAX_UPSCALE = 2;
const GAP = 12;
// The 1px ring room around the stage and the card border, on both sides.
const CARD_CHROME = 4;

/** One value for every image card: switching one card switches them all. */
function shared<T>(initial: T) {
  let value = initial;
  const listeners = new Set<() => void>();
  const set = (next: T) => {
    value = next;
    for (const listener of listeners) listener();
  };
  const subscribe = (listener: () => void) => {
    listeners.add(listener);
    return () => {
      listeners.delete(listener);
    };
  };
  const use = () => useSyncExternalStore(subscribe, () => value);
  return [use, set, () => value] as const;
}

const [useSharedMode, setSharedMode] = shared<ImageMode>("side-by-side");
const [useSharedZoom, setSharedZoom] = shared<ImageZoom>("fit");
// Screenshots in one change mostly share a size, so a card that has not read its images yet
// takes the size of the first image read. That keeps the page height close to the real one.
const [useFirstImageSize, setFirstImageSize, getFirstImageSize] = shared<
  { width: number; height: number } | undefined
>(undefined);

const sideOf = (url: string | undefined, state: ImageState) => {
  const loaded = typeof state === "object" ? state : undefined;
  return {
    loaded,
    error: state === "error",
    pending: url !== undefined && state === undefined,
    width: loaded?.width ?? 0,
    height: loaded?.height ?? 0,
  };
};

/** Labels in a row on the frame edges, so they never cover a pixel. */
const Labeled = ({
  width,
  left,
  right,
  children,
}: {
  width: number;
  left: string;
  right?: string;
  children: ReactNode;
}) => (
  <div className="flex flex-col gap-1.5" style={{ width }}>
    <div className="flex h-4 items-center justify-between gap-2 text-xs leading-none font-medium text-muted-foreground tabular-nums">
      <span className="truncate">{left}</span>
      {right !== undefined ? <span className="shrink-0">{right}</span> : null}
    </div>
    {children}
  </div>
);

const StageFrame = ({
  width,
  height,
  className,
  ...rest
}: ComponentProps<"div"> & { width: number; height: number }) => (
  <div
    {...rest}
    className={cn(
      "relative shrink-0 overflow-hidden rounded-md bg-[var(--diff-canvas)] ring-1 ring-border [background-image:repeating-conic-gradient(var(--muted)_0%_25%,var(--diff-canvas)_0%_50%)] [background-size:12px_12px]",
      className,
    )}
    style={{ width, height }}
  />
);

const StageImage = ({
  src,
  alt,
  stage: { width, height, scale },
}: {
  src: string;
  alt: string;
  stage: ImageStageSize;
}) => (
  <img
    src={src}
    alt={alt}
    width={width}
    height={height}
    className="absolute top-0 left-0 max-w-none"
    style={{
      width,
      height,
      objectFit: "contain",
      objectPosition: "left top",
      imageRendering: crispScale(scale) ? "pixelated" : "auto",
    }}
  />
);

/**
 * `onCardWidth` gets the width a one-sided card needs to show its image at the fit height,
 * so the card does not leave empty space beside a narrow image.
 */
export function ImageDiff({
  path,
  status,
  onCardWidth,
}: {
  path: string;
  status: FileStatus;
  onCardWidth: (width: number) => void;
}) {
  const hasOld = status !== "added";
  const hasNew = status !== "deleted";
  const oldUrl = hasOld ? resourceHref({ kind: "image", path, side: "old" }) : undefined;
  const newUrl = hasNew ? resourceHref({ kind: "image", path, side: "new" }) : undefined;
  const both = oldUrl !== undefined && newUrl !== undefined;
  const hostRef = useRef<HTMLDivElement | null>(null);
  const [box, setBox] = useState({ width: 0, maxHeight: 0 });
  useLayoutEffect(() => {
    const node = hostRef.current;
    if (node === null) return;
    const measure = () => {
      const width = Math.floor(node.clientWidth);
      const maxHeight = Math.max(120, Math.round(window.innerHeight * 0.7));
      setBox((current) =>
        current.width === width && current.maxHeight === maxHeight ? current : { width, maxHeight },
      );
    };
    measure();
    const obs = new ResizeObserver(measure);
    obs.observe(node);
    window.addEventListener("resize", measure);
    return () => {
      obs.disconnect();
      window.removeEventListener("resize", measure);
    };
  }, []);

  const priority = useViewportPriority(hostRef);
  const oldImage = sideOf(oldUrl, useImage(oldUrl, priority));
  const newImage = sideOf(newUrl, useImage(newUrl, priority));
  const sharedMode = useSharedMode();
  // Slider and pixel diff need both images. With one missing, side by side still shows the other.
  const mode = oldImage.error || newImage.error ? "side-by-side" : sharedMode;
  const zoom = useSharedZoom();
  const firstImageSize = useFirstImageSize();
  const [wipe, setWipe] = useState(50);

  const firstLoaded = oldImage.loaded ?? newImage.loaded;
  useEffect(() => {
    if (firstLoaded !== undefined && getFirstImageSize() === undefined) {
      setFirstImageSize({ width: firstLoaded.width, height: firstLoaded.height });
    }
  }, [firstLoaded]);

  // The caption stays hidden until the size is real.
  const pending = oldImage.pending || newImage.pending;
  const estimate = pending ? firstImageSize : undefined;
  const naturalWidth = Math.max(oldImage.width, newImage.width, estimate?.width ?? 0);
  const naturalHeight = Math.max(oldImage.height, newImage.height, estimate?.height ?? 0);
  const inner = Math.max(0, box.width - PAD * 2);
  const stage = computeImageStage(
    zoom,
    both && mode === "side-by-side",
    naturalWidth,
    naturalHeight,
    inner,
    box.maxHeight,
  );
  const ready =
    stage.width > 0 &&
    (oldImage.loaded !== undefined || newImage.loaded !== undefined || estimate !== undefined);
  const singleWidth = computeSingleCardWidth(
    both,
    pending,
    zoom,
    naturalWidth,
    naturalHeight,
    box.maxHeight,
  );

  useEffect(() => {
    if (singleWidth > 0) onCardWidth(singleWidth + PAD * 2 + CARD_CHROME);
  }, [onCardWidth, singleWidth]);

  const missing = missingImageMessage(oldImage.error, newImage.error);

  const renderSidePane = (label: string, side: ReturnType<typeof sideOf>) => {
    let body: ReactNode = null;
    if (side.error) {
      body = (
        <p className="flex h-full items-center px-3 text-sm text-muted-foreground">Image missing</p>
      );
    } else if (side.loaded !== undefined) {
      body = <StageImage src={side.loaded.src} alt={label} stage={stage} />;
    }
    return (
      <Labeled width={stage.width} left={label}>
        <StageFrame width={stage.width} height={stage.height}>
          {body}
        </StageFrame>
      </Labeled>
    );
  };

  return (
    <div ref={hostRef} className="min-w-0">
      {missing !== null ? <p className="px-3 py-2 text-sm text-warn">{missing}</p> : null}
      {!ready && missing === null ? (
        <p className="px-3 py-2 text-sm text-muted-foreground">Reading image…</p>
      ) : null}
      {ready ? (
        <figure className="flex w-full flex-col items-center gap-2" style={{ padding: PAD }}>
          <div className={cn("w-full", zoom === "actual" && "max-h-[70vh] overflow-auto")}>
            <div className="mx-auto w-max p-px">
              {mode === "side-by-side" || !both ? (
                <div className="flex" style={{ gap: GAP }}>
                  {hasOld ? renderSidePane("Base", oldImage) : null}
                  {hasNew ? renderSidePane("Head", newImage) : null}
                </div>
              ) : null}
              {mode === "slider" && both ? (
                <WipeStage
                  oldSrc={oldImage.loaded?.src}
                  newSrc={newImage.loaded?.src}
                  stage={stage}
                  wipe={wipe}
                  onWipe={setWipe}
                />
              ) : null}
              {mode === "diff" && both ? (
                <PixelStage
                  oldImage={oldImage.loaded}
                  newImage={newImage.loaded}
                  near={priority !== "background"}
                  naturalWidth={naturalWidth}
                  naturalHeight={naturalHeight}
                  stage={stage}
                />
              ) : null}
            </div>
          </div>
          <figcaption
            className={cn(
              "flex flex-wrap items-center justify-center gap-x-3 gap-y-1.5 text-xs tabular-nums text-muted-foreground",
              pending && "invisible",
            )}
          >
            <span>
              {naturalWidth} × {naturalHeight} px · {stageScaleLabel(stage.scale)}
            </span>
            <Tip label="Applies to every image">
              <span className="flex items-center gap-1.5">
                <span aria-hidden className="text-foreground">
                  Zoom <span className="text-muted-foreground">· all images</span>
                </span>
                <Segmented label="Zoom" size="sm">
                  <SegmentedItem active={zoom === "fit"} onClick={() => setSharedZoom("fit")}>
                    Fit
                  </SegmentedItem>
                  <SegmentedItem active={zoom === "actual"} onClick={() => setSharedZoom("actual")}>
                    100%
                  </SegmentedItem>
                </Segmented>
              </span>
            </Tip>
          </figcaption>
        </figure>
      ) : null}
    </div>
  );
}

/** The compare mode for every image card. Each copy shows and sets the same shared mode. */
export function ImageModeControl() {
  const mode = useSharedMode();
  const items: readonly [ImageMode, string, string][] = [
    ["side-by-side", "Side by side", "Base and head next to each other"],
    ["slider", "Slider", "Drag across the image to compare"],
    ["diff", "Pixel diff", "Show only the pixels that differ"],
  ];
  return (
    <Segmented label="Compare" size="sm">
      {items.map(([id, label, hint]) => (
        <SegmentedItem key={id} active={mode === id} onClick={() => setSharedMode(id)} hint={hint}>
          {label}
        </SegmentedItem>
      ))}
    </Segmented>
  );
}

function WipeStage({
  oldSrc,
  newSrc,
  stage,
  wipe,
  onWipe,
}: {
  oldSrc: string | undefined;
  newSrc: string | undefined;
  stage: ImageStageSize;
  wipe: number;
  onWipe: (value: number) => void;
}) {
  const frameRef = useRef<HTMLDivElement>(null);
  const move = (clientX: number) => {
    const rect = frameRef.current?.getBoundingClientRect();
    if (rect && rect.width > 0) {
      onWipe(Math.min(100, Math.max(0, ((clientX - rect.left) / rect.width) * 100)));
    }
  };
  return (
    <figure className="group relative shrink-0">
      <input
        type="range"
        min={0}
        max={100}
        value={Math.round(wipe)}
        aria-label="Drag to compare"
        className="sr-only"
        onChange={(event) => onWipe(Number(event.target.value))}
      />
      <Labeled width={stage.width} left="Base" right="Head">
        <StageFrame
          ref={frameRef}
          width={stage.width}
          height={stage.height}
          className="cursor-col-resize touch-none"
          onPointerDown={(event) => {
            event.preventDefault();
            event.currentTarget.setPointerCapture(event.pointerId);
            move(event.clientX);
          }}
          onPointerMove={(event) => {
            if (event.buttons !== 0) move(event.clientX);
          }}
        >
          {/* Base sits on the left and head on the right, the same as side by side. */}
          {/* Clip both sides, so empty or transparent base area shows the bench, not the head. */}
          {oldSrc && newSrc ? (
            <>
              <div className="absolute inset-0" style={{ clipPath: `inset(0 0 0 ${wipe}%)` }}>
                <StageImage src={newSrc} alt="Head" stage={stage} />
              </div>
              <div className="absolute inset-0" style={{ clipPath: `inset(0 ${100 - wipe}% 0 0)` }}>
                <StageImage src={oldSrc} alt="Base" stage={stage} />
              </div>
            </>
          ) : null}
          <div
            className="pointer-events-none absolute inset-y-0"
            style={{ left: `${wipe}%` }}
            aria-hidden
          >
            <span className="absolute inset-y-0 left-0 w-0.5 -translate-x-1/2 bg-primary" />
            <Tip label="Drag to compare">
              <span className="pointer-events-auto absolute top-1/2 left-0 flex size-8 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full border border-border bg-card text-muted-foreground shadow-card group-has-[:focus-visible]:ring-2 group-has-[:focus-visible]:ring-ring/60">
                <ChevronsLeftRightIcon className="size-4" />
              </span>
            </Tip>
          </div>
        </StageFrame>
      </Labeled>
    </figure>
  );
}

function PixelStage({
  oldImage,
  newImage,
  near,
  naturalWidth,
  naturalHeight,
  stage,
}: {
  oldImage: LoadedImage | undefined;
  newImage: LoadedImage | undefined;
  near: boolean;
  naturalWidth: number;
  naturalHeight: number;
  stage: ImageStageSize;
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [stats, setStats] = useState<{ changed: number; total: number } | "failed" | null>(null);
  useEffect(() => {
    if (!near || !oldImage || !newImage) return;
    let answered = false;
    const job = queuePixelDiff(
      { oldImage, newImage, width: naturalWidth, height: naturalHeight },
      (result) => {
        answered = true;
        if (result === null) return setStats("failed");
        const canvas = canvasRef.current;
        const ctx = canvas?.getContext("2d");
        if (canvas == null || ctx == null) return;
        canvas.width = naturalWidth;
        canvas.height = naturalHeight;
        ctx.drawImage(result.bitmap, 0, 0);
        setStats({ changed: result.changed, total: result.total });
      },
    );
    // The count of an earlier run must not sit over an empty canvas.
    if (!answered) setStats(null);
    return job.cancel;
  }, [near, naturalHeight, naturalWidth, newImage, oldImage]);

  const left = pixelDiffCaption(stats);
  return (
    <figure className="shrink-0">
      <Labeled width={stage.width} left={left}>
        <StageFrame width={stage.width} height={stage.height}>
          {near ? (
            <canvas
              ref={canvasRef}
              className="block size-full"
              style={{ imageRendering: crispScale(stage.scale) ? "pixelated" : "auto" }}
            />
          ) : null}
        </StageFrame>
      </Labeled>
    </figure>
  );
}

function computeImageStage(
  zoom: ImageZoom,
  twoColumns: boolean,
  naturalWidth: number,
  naturalHeight: number,
  innerWidth: number,
  maxHeight: number,
): ImageStageSize {
  if (zoom === "actual") return { width: naturalWidth, height: naturalHeight, scale: 1 };
  if (twoColumns) {
    return fitTwoColumnStage(naturalWidth, naturalHeight, innerWidth, maxHeight, GAP, MAX_UPSCALE);
  }
  return fitImageStage(naturalWidth, naturalHeight, innerWidth, maxHeight, MAX_UPSCALE);
}

function computeSingleCardWidth(
  both: boolean,
  pending: boolean,
  zoom: ImageZoom,
  naturalWidth: number,
  naturalHeight: number,
  maxHeight: number,
): number {
  if (both || pending) return 0;
  if (zoom === "actual") return naturalWidth;
  return fitImageStage(naturalWidth, naturalHeight, Infinity, maxHeight, MAX_UPSCALE).width;
}

function missingImageMessage(oldError: boolean, newError: boolean): string | null {
  if (oldError && newError) {
    return "These images are not in this clone. Fetch Git LFS objects, then reload the page.";
  }
  if (oldError) {
    return "The base image is not in this clone. Fetch Git LFS objects, then reload the page.";
  }
  if (newError) {
    return "The head image is not in this clone. Fetch Git LFS objects, then reload the page.";
  }
  return null;
}

function pixelDiffCaption(stats: { changed: number; total: number } | "failed" | null): string {
  if (stats === null) return "";
  if (stats === "failed") return "The pixels could not be compared";
  return `${stats.changed.toLocaleString()} of ${stats.total.toLocaleString()} pixels differ`;
}
