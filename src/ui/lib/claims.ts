import { useEffect } from "react";
import {
  citationIds,
  groupIdForPinnedSource,
  groupSourceIds,
  isLinePinned,
} from "../../schema/source.ts";
import type { Attention, ReviewDocument, Source } from "../../schema/types.ts";
import { groupParts, type PartGroup } from "./parts.ts";
import type { Selection } from "./selection.ts";

export type Claim = { key: string; groupId?: string; sourceIds: string[] };
export type ClaimGroup = PartGroup & { attention?: Attention };
export type SourceOpenTarget = { selection: Selection; claimKey?: string; commentId?: string };

export function lookForKey(index: number): string {
  return `look-for:${index}`;
}

export function attentionKey(groupId: string): string {
  return `attention:${groupId}`;
}

/** Document lookFor first, then group attentions in reading order. */
export function reviewClaims(
  document: { lookFor?: readonly string[] },
  groups: readonly ClaimGroup[],
): Claim[] {
  const byId = new Map(groups.map((group) => [group.id, group]));
  return [
    ...(document.lookFor ?? []).map((text, index) => ({
      key: lookForKey(index),
      sourceIds: citationIds(text),
    })),
    ...groupParts(groups)
      .flatMap((part) => part.groupIds)
      .flatMap((id) => {
        const attention = byId.get(id)?.attention;
        return attention === undefined
          ? []
          : [{ key: attentionKey(id), groupId: id, sourceIds: citationIds(attention.note) }];
      }),
  ];
}

export function openTargetForSource(
  source: Source,
  claims: readonly Claim[],
  document: ReviewDocument,
  currentGroupId?: string,
  renames?: ReadonlyMap<string, string>,
): SourceOpenTarget {
  const claimTarget = (claim: Claim): SourceOpenTarget => ({
    selection:
      claim.groupId === undefined ? { kind: "overview" } : { kind: "group", id: claim.groupId },
    claimKey: claim.key,
  });
  if (isLinePinned(source)) {
    const groupId = groupIdForPinnedSource(document, source, renames);
    if (groupId !== undefined) {
      return { selection: { kind: "group", id: groupId }, commentId: source.id };
    }
  }
  const citing = claims.filter((claim) => claim.sourceIds.includes(source.id));
  const currentClaim = citing.find(
    (claim) => claim.groupId !== undefined && claim.groupId === currentGroupId,
  );
  if (currentClaim !== undefined) return claimTarget(currentClaim);
  if (currentGroupId !== undefined) {
    const current = document.groups.find((group) => group.id === currentGroupId);
    if (current !== undefined && groupSourceIds(current).includes(source.id)) {
      return { selection: { kind: "group", id: currentGroupId } };
    }
  }
  const groupClaim = citing.find((claim) => claim.groupId !== undefined);
  if (groupClaim !== undefined) return claimTarget(groupClaim);
  const named = document.groups.find((group) => groupSourceIds(group).includes(source.id));
  if (named !== undefined) return { selection: { kind: "group", id: named.id } };
  const docClaim = citing.find((claim) => claim.groupId === undefined);
  return docClaim !== undefined ? claimTarget(docClaim) : { selection: { kind: "overview" } };
}

/** Scrolls the `[data-claim]` element with this key into view when the key changes. */
export function useClaimFocus(focusKey: string | undefined): void {
  useEffect(() => {
    if (focusKey === undefined) {
      return;
    }
    const el = document.querySelector(`[data-claim="${CSS.escape(focusKey)}"]`);
    if (!(el instanceof HTMLElement)) {
      return;
    }
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    el.scrollIntoView({ block: "center", behavior: reduce ? "instant" : "smooth" });
  }, [focusKey]);
}
