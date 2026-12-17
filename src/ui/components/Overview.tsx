import { useRef, useState, type ReactNode } from "react";
import { ArrowRightIcon, InfoIcon } from "lucide-react";
import { type ReviewMeta } from "../api.ts";
import type { ApiDiffBucket } from "../../api/types.ts";
import { padIndex, sizeLabel } from "../../schema/types.ts";
import { cn } from "@/lib/utils.ts";
import { askAgentPrompt } from "../lib/agent-prompt.ts";
import { groupOrderIndex, isMixedReview, partColor, partSummary, type Part } from "../lib/parts.ts";
import { readingStatus, reviewReadingPaths, skippedBinaryNote } from "../lib/reading-progress.ts";
import { useScrollEdges } from "../lib/scroll-edges.ts";
import type { Selection } from "../lib/selection.ts";
import { shortSha } from "../api.ts";
import { Brief, ProseField } from "./GroupBrief.tsx";
import { AskAgent } from "./AskAgent.tsx";
import { AttentionToggle } from "./Attention.tsx";
import { DiffStat } from "./DiffStat.tsx";
import { HashLink, hashLinkText } from "./HashLink.tsx";
import { InlineMd } from "./InlineMd.tsx";
import { Kbd } from "./Kbd.tsx";
import {
  BriefField,
  briefProse,
  briefRail,
  contentColumn,
  labelText,
  scrollFade,
  splitAside,
  splitMain,
  splitRoot,
  splitRow,
  stackedNoFade,
} from "./Kicker.tsx";
import { LookForList } from "./LookForList.tsx";
import { SourceList } from "./SourceList.tsx";
import { GroupViewedToggle } from "./ViewedToggle.tsx";
import { bucketShowsFileCount, DIFF_BUCKET_LABELS } from "../../schema/buckets.ts";
import { buttonVariants } from "@/components/ui/button.tsx";
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from "@/components/ui/collapsible.tsx";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip.tsx";

function BucketStat(props: { item: ApiDiffBucket }) {
  const { item } = props;
  const label = DIFF_BUCKET_LABELS[item.bucket];
  if (bucketShowsFileCount(item)) {
    return (
      <span>
        {label}{" "}
        <span className="tabular-nums">
          {item.files} {item.files === 1 ? "file" : "files"}
        </span>
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1">
      <span>{label}</span>
      <DiffStat removed={item.removed} added={item.added} />
    </span>
  );
}

function SkippedFiles(props: { paths: string }) {
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <button
          type="button"
          aria-label="Skipped files"
          className="inline-flex size-3.5 items-center justify-center border-0 bg-transparent p-0 text-muted-foreground hover:text-foreground"
        >
          <InfoIcon aria-hidden className="size-3.5" />
        </button>
      </TooltipTrigger>
      <TooltipContent className="max-w-xs">
        Skipped: <span className="font-mono">{props.paths}</span>
      </TooltipContent>
    </Tooltip>
  );
}

/**
 * Up to this many groups, the Overview is one column with Things to check above Groups, so the
 * group list cannot push the checks down. More groups, or a review with parts, use the split.
 */
const SINGLE_COLUMN_MAX_GROUPS = 4;

export function Overview(props: {
  meta: ReviewMeta;
  parts: Part[];
  viewedPaths: ReadonlySet<string>;
  onSelect: (selection: Selection) => void;
  onOpenAttention: (groupId: string) => void;
  onSetGroupViewed: (paths: readonly string[], viewed: boolean) => void;
  focusClaimKey?: string;
}) {
  const { meta, parts, viewedPaths, onSelect, onOpenAttention, onSetGroupViewed, focusClaimKey } =
    props;
  const onOpenGroup = (id: string) => onSelect({ kind: "group", id });
  const since = meta.changes?.since.headSha;
  const mixed = isMixedReview(parts);
  const byId = new Map(meta.groups.map((group) => [group.id, group]));
  const sources = meta.document.sources ?? [];
  const groupCount = meta.groups.length;
  const fileCount = reviewReadingPaths(meta).length;
  const skipped = skippedBinaryNote(meta.skipped);
  const firstId = parts[0]?.groupIds[0];
  const first = firstId === undefined ? undefined : byId.get(firstId);
  const singleColumn = !mixed && groupCount <= SINGLE_COLUMN_MAX_GROUPS;

  const groupList = (
    <div className="flex flex-col gap-7">
      {parts.map((part) => (
        <PartSection
          key={part.groupIds.join("\0")}
          part={part}
          parts={parts}
          mixed={mixed}
          listedParts={meta.document.parts}
          byId={byId}
          viewedPaths={viewedPaths}
          onOpenGroup={onOpenGroup}
          onOpenAttention={onOpenAttention}
          onSetGroupViewed={onSetGroupViewed}
        />
      ))}
    </div>
  );

  const brief = (
    <Brief
      kicker={
        <>
          <Tooltip>
            <TooltipTrigger asChild>
              <span className="cursor-default whitespace-nowrap">
                {groupCount} {groupCount === 1 ? "group" : "groups"} · {fileCount}{" "}
                {fileCount === 1 ? "file" : "files"}
              </span>
            </TooltipTrigger>
            <TooltipContent>{reviewSizeLabel(meta.document.size)}</TooltipContent>
          </Tooltip>
          {skipped !== null ? <SkippedFiles paths={skipped} /> : null}
          {meta.buckets.map((item) => (
            <span
              key={item.bucket}
              className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap"
            >
              <span aria-hidden>·</span>
              <BucketStat item={item} />
            </span>
          ))}
          {meta.changes !== undefined ? (
            <>
              <span aria-hidden>·</span>
              <Tooltip>
                <TooltipTrigger asChild>
                  <span>
                    <HashLink
                      selection={{ kind: "changes" }}
                      onSelect={onSelect}
                      className={cn("text-primary", hashLinkText)}
                    >
                      {since === undefined
                        ? "What changed"
                        : `What changed since ${shortSha(since)}`}
                    </HashLink>
                  </span>
                </TooltipTrigger>
                <TooltipContent className="flex items-center gap-2">
                  Open the changes since the last review <Kbd>h</Kbd>
                </TooltipContent>
              </Tooltip>
            </>
          ) : null}
        </>
      }
      title={meta.document.title}
      titleSize="overview"
      className="min-w-0 flex-1"
      kickerExtra={<AskAgent prompt={askAgentPrompt("overview")} scope="overview" />}
    >
      {first !== undefined ? (
        <p className="mt-1 mb-6 flex min-w-0">
          <HashLink
            selection={{ kind: "group", id: first.id }}
            onSelect={() => onOpenGroup(first.id)}
            className={cn(buttonVariants({ size: "sm" }), "max-w-full")}
          >
            <span className="min-w-0 truncate">
              Start with {padIndex(groupOrderIndex(parts, first.id))} {first.title}
            </span>
            <ArrowRightIcon aria-hidden />
          </HashLink>
        </p>
      ) : null}
      <ProseField
        kicker="Why"
        kickerId="review-why"
        text={meta.document.why}
        commentKey="overview:why"
        commentLabel="Overview · Why"
      />
      <ProseField
        kicker="What"
        kickerId="review-what"
        text={meta.document.summary}
        commentKey="overview:what"
        commentLabel="Overview · What"
      />
      <LookForList items={meta.document.lookFor ?? []} focusKey={focusClaimKey} />
      {singleColumn ? (
        <BriefField kicker="Groups" className="mt-8">
          {groupList}
        </BriefField>
      ) : null}
      <SourceList
        ids={sources.map((source) => source.id)}
        sources={sources}
        mixed={mixed}
        parts={parts}
      />
    </Brief>
  );

  const rootClass = cn(
    splitRoot,
    "mb-5 [[data-motion=group]_&]:[view-transition-name:review-overview]",
  );

  if (singleColumn) {
    return (
      <div className={rootClass}>
        <div className="mx-auto max-w-[42rem]">{brief}</div>
      </div>
    );
  }

  return <SplitOverview className={rootClass} brief={brief} groupList={groupList} />;
}

/** The brief in a sticky column beside the group list. */
function SplitOverview(props: { className: string; brief: ReactNode; groupList: ReactNode }) {
  const asideRef = useRef<HTMLElement>(null);
  useScrollEdges(asideRef);
  return (
    <div className={props.className}>
      <div className={splitRow}>
        <aside
          ref={asideRef}
          className={cn(
            splitAside("overview"),
            scrollFade,
            stackedNoFade,
            "flex items-stretch gap-3 min-[800px]:gap-4",
          )}
        >
          <span aria-hidden className={cn(briefRail, "bg-border")} />
          {props.brief}
        </aside>
        <div
          className={cn(
            splitMain,
            contentColumn,
            "mt-8 @min-[60rem]/review:mt-0 @min-[60rem]/review:max-w-none",
          )}
        >
          <h2 className={cn("mb-1.5 flex min-h-8 items-center", labelText)}>Groups</h2>
          {props.groupList}
        </div>
      </div>
    </div>
  );
}

function reviewSizeLabel(size: ReviewMeta["document"]["size"]): string {
  const label = sizeLabel(size);
  return `${label.charAt(0).toUpperCase()}${label.slice(1)} review`;
}

function PartSection(props: {
  part: Part;
  parts: Part[];
  mixed: boolean;
  listedParts: ReviewMeta["document"]["parts"];
  byId: Map<string, ReviewMeta["groups"][number]>;
  viewedPaths: ReadonlySet<string>;
  onOpenGroup: (id: string) => void;
  onOpenAttention: (groupId: string) => void;
  onSetGroupViewed: (paths: readonly string[], viewed: boolean) => void;
}) {
  const {
    part,
    parts,
    mixed,
    listedParts,
    byId,
    viewedPaths,
    onOpenGroup,
    onOpenAttention,
    onSetGroupViewed,
  } = props;
  const firstId = part.groupIds[0];
  const summary = part.groupIds.length > 1 ? partSummary(listedParts, part.title) : undefined;
  return (
    <section className="min-w-0" aria-label={part.title ?? "Groups"}>
      {mixed && part.title !== undefined && firstId !== undefined ? (
        <header className="mb-2.5">
          <HashLink
            selection={{ kind: "group", id: firstId }}
            onSelect={() => onOpenGroup(firstId)}
            className="inline-flex min-h-8 items-center gap-2 rounded-sm text-sm leading-[1.45] font-semibold text-foreground underline-offset-2 hover:underline"
            ariaLabel={`Open part ${part.title}`}
          >
            <span
              aria-hidden
              className="size-2 shrink-0 rounded-full"
              style={{ backgroundColor: partColor(part.colorIndex) }}
            />
            {part.title}
          </HashLink>
          {summary !== undefined ? (
            <p className={cn(briefProse, "text-muted-foreground")}>
              <InlineMd text={summary} />
            </p>
          ) : null}
        </header>
      ) : null}
      <div className="flex items-stretch gap-3">
        <span
          aria-hidden
          className={briefRail}
          style={{
            backgroundColor: mixed ? partColor(part.colorIndex) : "var(--muted-foreground)",
          }}
        />
        <ol className="m-0 flex min-w-0 flex-1 list-none flex-col p-0">
          {part.groupIds.map((id) => {
            const group = byId.get(id);
            if (group === undefined) {
              return null;
            }
            const needs = (group.dependsOn ?? []).flatMap((dep) => {
              const index = groupOrderIndex(parts, dep);
              const title = byId.get(dep)?.title;
              return index > 0
                ? [title === undefined ? padIndex(index) : `${padIndex(index)} ${title}`]
                : [];
            });
            return (
              <OverviewGroupRow
                key={group.id}
                group={group}
                orderIndex={groupOrderIndex(parts, id)}
                needs={needs}
                viewedPaths={viewedPaths}
                onOpenGroup={onOpenGroup}
                onOpenAttention={onOpenAttention}
                onSetGroupViewed={onSetGroupViewed}
              />
            );
          })}
        </ol>
      </div>
    </section>
  );
}

function OverviewGroupRow(props: {
  group: ReviewMeta["groups"][number];
  orderIndex: number;
  needs: string[];
  viewedPaths: ReadonlySet<string>;
  onOpenGroup: (id: string) => void;
  onOpenAttention: (groupId: string) => void;
  onSetGroupViewed: (paths: readonly string[], viewed: boolean) => void;
}) {
  const { group, orderIndex, needs, viewedPaths, onOpenGroup, onOpenAttention, onSetGroupViewed } =
    props;
  const [attentionOpen, setAttentionOpen] = useState(false);
  const reading = readingStatus(group.files, viewedPaths);
  const done = reading !== null && reading.left === 0;
  const fileCount = group.files.length;
  return (
    <li className="relative isolate rounded-md px-2 py-2 transition-colors duration-[var(--motion)] ease-[var(--motion-ease)] hover:bg-accent/50">
      <div className="flex min-w-0 items-start gap-3">
        <span className="w-5 shrink-0 text-xs leading-5 font-medium tabular-nums text-muted-foreground">
          {padIndex(orderIndex)}
        </span>
        <Collapsible
          open={attentionOpen}
          onOpenChange={setAttentionOpen}
          className="min-w-0 flex-1"
        >
          <div className="flex min-w-0 flex-wrap items-center gap-x-1.5 gap-y-0.5 max-[799px]:gap-y-1">
            <HashLink
              selection={{ kind: "group", id: group.id }}
              onSelect={() => onOpenGroup(group.id)}
              className={cn(
                "min-w-0 rounded-sm text-sm leading-5 font-medium text-foreground underline-offset-2 after:absolute after:inset-0 hover:underline",
                done && "text-muted-foreground",
              )}
            >
              {group.title}
            </HashLink>
            {group.attention !== undefined ? (
              <CollapsibleTrigger asChild>
                <AttentionToggle kind={group.attention.kind} open={attentionOpen} />
              </CollapsibleTrigger>
            ) : null}
            {fileCount > 0 ? (
              <span className="shrink-0 text-xs leading-5 text-muted-foreground tabular-nums">
                · {fileCount} {fileCount === 1 ? "file" : "files"}
              </span>
            ) : null}
            {!group.skippable && (group.removed > 0 || group.added > 0) ? (
              <DiffStat removed={group.removed} added={group.added} />
            ) : null}
            {group.skippable ? (
              <GroupViewedToggle
                paths={group.files}
                viewedPaths={viewedPaths}
                groupTitle={group.title}
                onChange={onSetGroupViewed}
                compact
              />
            ) : null}
          </div>
          {needs.length > 0 ? (
            <p className="m-0 mt-0.5 max-w-[72ch] text-[13px] leading-[1.5] text-muted-foreground">
              Depends on {needs.join(", ")}
            </p>
          ) : null}
          {group.summary.trim() !== "" ? (
            <p className="m-0 mt-0.5 line-clamp-2 max-w-[72ch] text-[13px] leading-[1.5] text-muted-foreground [&_a]:relative [&_a]:z-10 [&_[role=link]]:relative [&_[role=link]]:z-10 [&_[data-slot=hover-card-trigger]]:relative [&_[data-slot=hover-card-trigger]]:z-10 [&_[data-slot=tooltip-trigger]]:relative [&_[data-slot=tooltip-trigger]]:z-10">
              <InlineMd text={group.summary} />
            </p>
          ) : null}
          {group.attention !== undefined ? (
            <CollapsibleContent className="relative z-10 mt-2 max-w-[72ch] rounded-md border border-warn/30 bg-warn/[0.06] px-3 py-2">
              <p className="m-0 text-[13px] leading-[1.5] text-foreground">
                <InlineMd text={group.attention.note} />
              </p>
              <p className="m-0 mt-1.5">
                <HashLink
                  selection={{ kind: "group", id: group.id }}
                  onSelect={() => onOpenAttention(group.id)}
                  className={cn(
                    "inline-flex items-center gap-1 rounded-sm text-xs font-medium text-warn max-[799px]:-my-2.5 max-[799px]:min-h-11",
                    hashLinkText,
                  )}
                >
                  Open in group
                  <ArrowRightIcon aria-hidden className="size-3" />
                </HashLink>
              </p>
            </CollapsibleContent>
          ) : null}
        </Collapsible>
      </div>
    </li>
  );
}
