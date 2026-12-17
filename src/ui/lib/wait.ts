import { useEffect, useState } from "react";

export const WAIT_REVEAL_MS = 180;

export const waitCopy = {
  review: "Reading the review.",
  group: "Reading git.",
  file: "Reading this file.",
  blame: "Reading blame.",
  lockfile: "Reading the lockfile.",
} as const;

export function waitVisible(active: boolean, elapsedMs: number, delayMs = WAIT_REVEAL_MS): boolean {
  return active && elapsedMs >= delayMs;
}

export function useDelayedFlag(active: boolean, delayMs: number): boolean {
  const [elapsedMs, setElapsedMs] = useState(delayMs <= 0 ? delayMs : 0);
  useEffect(() => {
    setElapsedMs(0);
    if (!active || delayMs <= 0) return;
    const id = window.setTimeout(() => setElapsedMs(delayMs), delayMs);
    return () => window.clearTimeout(id);
  }, [active, delayMs]);
  return waitVisible(active, elapsedMs, delayMs);
}
