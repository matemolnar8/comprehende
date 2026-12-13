import { useMemo, type RefObject } from "react";
import type { ReviewMeta } from "../api.ts";
import { REVIEW_BUCKETS } from "../../api/types.ts";
import type { GroupFile } from "../lib/group-files.ts";
import type { FileComment } from "../lib/source-display.ts";
import type { InspectorState } from "./Inspector.tsx";
import { Inspector } from "./Inspector.tsx";
import { Changes } from "./Changes.tsx";
import { Overview } from "./Overview.tsx";
import { Group } from "./Group.tsx";
import { cn } from "@/lib/utils.ts";
import {
  sameSelection,
  selectionNavLabel,
  selectionStack,
  type Selection,
} from "../lib/selection.ts";
import type { Part } from "../lib/parts.ts";

export function ReviewStage(props: {
  inspector: InspectorState | null;
  wrap: boolean;
  setInspector: (inspector: InspectorState) => void;
  onCloseInspector: () => void;
  mainRef: RefObject<HTMLElement | null>;
  hunksLoading: boolean;
  compact?: boolean;
  className?: string;
  selection: Selection | null;
  meta: ReviewMeta;
  parts: Part[];
  selectedGroup: ReviewMeta["groups"][number] | null;
  strandColor?: string;
  hunkError: string | null;
  files: GroupFile[];
  activeHunk: number;
  split: boolean;
  splitRatio: number;
  viewedPaths: ReadonlySet<string>;
  onScrollToHunk: (index: number) => void;
  onSelect: (selection: Selection) => void;
  onOpenAttention: (groupId: string) => void;
  onOpenFile: (path: string) => void;
  onSplitRatio: (ratio: number) => void;
  onViewed: (path: string, viewed: boolean) => void;
  onSetGroupViewed: (paths: readonly string[], viewed: boolean) => void;
  comments: FileComment[];
  focusCommentId?: string;
  focusClaimKey?: string;
}) {
  const pad = props.compact === true ? "px-4 py-4" : "px-8 py-7";
  const next = nextSelection(props.meta, props.selection);
  const rangeShas = useMemo(
    () => new Set(props.meta.commits.map((commit) => commit.sha)),
    [props.meta.commits],
  );
  if (props.inspector !== null) {
    return (
      <Inspector
        inspector={props.inspector}
        wrap={props.wrap}
        setInspector={props.setInspector}
        onClose={props.onCloseInspector}
        rangeShas={rangeShas}
      />
    );
  }
  return (
    <main
      ref={props.mainRef}
      className={cn("h-full overflow-auto", pad, props.className)}
      aria-busy={props.hunksLoading}
    >
      {props.selection?.kind === "overview" ? (
        <Overview
          meta={props.meta}
          parts={props.parts}
          viewedPaths={props.viewedPaths}
          onSelect={props.onSelect}
          onOpenAttention={props.onOpenAttention}
          onSetGroupViewed={props.onSetGroupViewed}
          focusClaimKey={props.focusClaimKey}
        />
      ) : props.selection?.kind === "changes" && props.meta.changes !== undefined ? (
        <Changes
          changes={props.meta.changes}
          groups={props.meta.groups}
          onSelect={props.onSelect}
        />
      ) : (
        <Group
          group={props.selectedGroup}
          bucket={
            props.selection?.kind === REVIEW_BUCKETS.lockfiles
              ? REVIEW_BUCKETS.lockfiles
              : props.selection?.kind === REVIEW_BUCKETS.unassigned
                ? REVIEW_BUCKETS.unassigned
                : undefined
          }
          groups={props.meta.groups}
          strandColor={props.strandColor}
          loading={props.hunksLoading}
          hunkError={props.hunkError}
          files={props.hunksLoading ? [] : props.files}
          activeHunk={props.activeHunk}
          split={props.split}
          splitRatio={props.splitRatio}
          wrap={props.wrap}
          viewedPaths={props.viewedPaths}
          onScrollToHunk={props.onScrollToHunk}
          onOpenGroup={(id) => props.onSelect({ kind: "group", id })}
          onOpenFile={props.onOpenFile}
          onSplitRatio={props.onSplitRatio}
          onViewed={props.onViewed}
          onSetGroupViewed={props.onSetGroupViewed}
          document={props.meta.document}
          comments={props.comments}
          focusCommentId={props.focusCommentId}
          focusClaimKey={props.focusClaimKey}
          next={next}
          nextLabel={selectionNavLabel(props.meta, next)}
          onSelect={props.onSelect}
        />
      )}
    </main>
  );
}

/** The page after this one in reading order: groups, then Unassigned and Lockfiles, then back to Overview. */
function nextSelection(meta: ReviewMeta, selection: Selection | null): Selection {
  const stack = selectionStack(meta);
  const current = stack.findIndex((item) => sameSelection(item, selection));
  return (current >= 0 ? stack[current + 1] : undefined) ?? { kind: "overview" };
}
