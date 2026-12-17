import { createContext, useContext, type ReactNode } from "react";
import type { FileSide } from "../../api/types.ts";
import type { ReviewMeta } from "../api.ts";
import type { GroupFile } from "./group-files.ts";
import type { Part } from "./parts.ts";
import type { Selection } from "./selection.ts";
import type { FileComment } from "./source-display.ts";

export type InspectorState = { path: string; mode: "file" | "blame"; side: FileSide };

export type ReviewCtx = {
  meta: ReviewMeta;
  selection: Selection | null;
  parts: Part[];
  viewedPaths: ReadonlySet<string>;
  wrap: boolean;
  split: boolean;
  effectiveSplit: boolean;
  splitRatio: number;
  busy: boolean;
  hunksLoading: boolean;
  hunkError: string | null;
  files: GroupFile[];
  activeHunk: number;
  comments: FileComment[];
  showComments: boolean;
  onToggleComments?: () => void;
  focusCommentId?: string;
  focusClaimKey?: string;
  inspector: InspectorState | null;
  sidebarOpen: boolean;
  selectedGroup: ReviewMeta["groups"][number] | null;
  strandColor?: string;
  onSidebar: () => void;
  onSelect: (selection: Selection) => void;
  onOpenAttention: (groupId: string) => void;
  onOpenFile: (path: string) => void;
  onCloseInspector: () => void;
  setInspector: (inspector: InspectorState) => void;
  onWrap: () => void;
  onSetSplit: (split: boolean) => void;
  onSplitRatio: (ratio: number) => void;
  onRefresh: () => void;
  onViewed: (path: string, viewed: boolean) => void;
  onSetGroupViewed: (paths: readonly string[], viewed: boolean) => void;
  onScrollToHunk: (index: number) => void;
};

const ReviewContext = createContext<ReviewCtx | null>(null);

export function ReviewProvider({ value, children }: { value: ReviewCtx; children: ReactNode }) {
  return <ReviewContext.Provider value={value}>{children}</ReviewContext.Provider>;
}

export function useReview(): ReviewCtx {
  const ctx = useContext(ReviewContext);
  if (ctx === null) throw new Error("useReview must be used within ReviewProvider");
  return ctx;
}
