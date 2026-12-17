import type { RefObject } from "react";
import { cn } from "@/lib/utils.ts";
import { useReview } from "../lib/review-ctx.tsx";
import { Changes } from "./Changes.tsx";
import { Group } from "./Group.tsx";
import { Inspector } from "./Inspector.tsx";
import { Overview } from "./Overview.tsx";

export function ReviewStage({
  mainRef,
  compact = false,
}: {
  mainRef: RefObject<HTMLElement | null>;
  compact?: boolean;
}) {
  const { meta, selection, inspector, hunksLoading } = useReview();

  if (inspector !== null) {
    return <Inspector />;
  }

  return (
    <main
      ref={mainRef}
      className={cn("h-full overflow-auto", compact ? "px-4 py-4" : "px-8 py-7")}
      aria-busy={hunksLoading}
    >
      {selection?.kind === "overview" ? (
        <Overview />
      ) : selection?.kind === "changes" && meta.changes !== undefined ? (
        <Changes />
      ) : (
        <Group />
      )}
    </main>
  );
}
