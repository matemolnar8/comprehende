import { useRef, useState, type ReactNode } from "react";
import { ArrowRightIcon, InfoIcon } from "lucide-react";
import { bucketShowsFileCount, DIFF_BUCKET_LABELS } from "../../schema/hunk-meta.ts";
import { padIndex, sizeLabel } from "../../schema/types.ts";
import { shortSha, type ReviewMeta } from "../api.ts";
import { buttonVariants } from "@/components/ui/button.tsx";
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from "@/components/ui/collapsible.tsx";
import { Kbd } from "@/components/ui/kbd.tsx";
import { Tip } from "@/components/ui/tooltip.tsx";
import { askAgentPrompt } from "../lib/agent-targets.ts";
import { lookForKey, useClaimFocus } from "../lib/claims.ts";
import { groupOrderIndex, isMixedReview, partColor, partSummary } from "../lib/parts.ts";
import { useReview } from "../lib/review-ctx.tsx";
import { useScrollEdges } from "../lib/scroll-edges.ts";
import { cn } from "../lib/utils.ts";
import {
  groupReadingFiles,
  readingStatus,
  reviewReadingFiles,
  skippedBinaryNote,
} from "../lib/viewed-files.ts";
import { AskAgent } from "./AskAgent.tsx";
import { AttentionToggle } from "./Attention.tsx";
import { DiffStat } from "./DiffStat.tsx";
import { Brief, BriefField, ProseField } from "./GroupBrief.tsx";
import { HashLink, hashLinkText } from "./HashLink.tsx";
import { InlineMd } from "./InlineMd.tsx";
import {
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
import { SourceList } from "./SourceList.tsx";
import { GroupViewedToggle } from "./ViewedToggle.tsx";
import { useTextComments } from "./YourComments.tsx";

/**
 * Up to this many groups, the Overview is one column with Things to check above Groups, so the
 * group list cannot push the checks down. More groups, or a review with parts, use the split.
 */
const SINGLE_COLUMN_MAX_GROUPS = 4;

function LookForItem({
  text,
  index,
  focusKey,
}: {
  text: string;
  index: number;
  focusKey?: string;
}) {
  const key = lookForKey(index);
  const focused = key === focusKey;
  const comments = useTextComments({
    kind: "text",
    key: "lookfor",
    label: `Things to check · item ${index + 1}`,
    quote: text,
  });
  return (
    <li
      data-claim={key}
      aria-current={focused ? "location" : undefined}
      className={cn(focused && "rounded-sm bg-accent shadow-[0_0_0_6px_var(--accent)]")}
    >
      <div className="flex gap-2.5">
        <span
          aria-hidden
          className="mt-[calc(0.75em-2px)] size-1 shrink-0 rounded-full bg-muted-foreground"
        />
        <div className={cn("min-w-0 flex-1", briefProse)}>
          <InlineMd text={text} />
        </div>
        {comments.button}
      </div>
      {comments.thread}
    </li>
  );
}

export function Overview() {
  const { meta, parts, onSelect, focusClaimKey } = useReview();
  useClaimFocus(focusClaimKey);
  const onOpenGroup = (id: string) => onSelect({ kind: "group", id });
  const since = meta.changes?.since.headSha;
  const mixed = isMixedReview(parts);
  const byId = new Map(meta.groups.map((group) => [group.id, group]));
  const sources = meta.document.sources ?? [];
  const lookFor = meta.document.lookFor ?? [];
  const groupCount = meta.groups.length;
  const fileCount = reviewReadingFiles(meta).length;
  const skipped = skippedBinaryNote(meta.skipped);
  const first = parts[0]?.groupIds[0] !== undefined ? byId.get(parts[0].groupIds[0]) : undefined;
  const singleColumn = !mixed && groupCount <= SINGLE_COLUMN_MAX_GROUPS;
  const size = sizeLabel(meta.document.size);

  const groupList = (
    <div className="flex flex-col gap-7">
      {parts.map((part) => {
        const firstId = part.groupIds[0];
        const summary =
          part.groupIds.length > 1 ? partSummary(meta.document.parts, part.title) : undefined;
        return (
          <section
            key={part.groupIds.join("\0")}
            className="min-w-0"
            aria-label={part.title ?? "Groups"}
          >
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
                  if (group === undefined) return null;
                  const needs = (group.dependsOn ?? []).flatMap((dep) => {
                    const orderIndex = groupOrderIndex(parts, dep);
                    const title = byId.get(dep)?.title;
                    return orderIndex > 0
                      ? [
                          title === undefined
                            ? padIndex(orderIndex)
                            : `${padIndex(orderIndex)} ${title}`,
                        ]
                      : [];
                  });
                  return (
                    <OverviewGroupRow
                      key={group.id}
                      group={group}
                      orderIndex={groupOrderIndex(parts, id)}
                      needs={needs}
                    />
                  );
                })}
              </ol>
            </div>
          </section>
        );
      })}
    </div>
  );

  const brief = (
    <Brief
      kicker={
        <>
          <Tip label={`${size.charAt(0).toUpperCase()}${size.slice(1)} review`}>
            <span className="cursor-default whitespace-nowrap">
              {groupCount} {groupCount === 1 ? "group" : "groups"} · {fileCount}{" "}
              {fileCount === 1 ? "file" : "files"}
            </span>
          </Tip>
          {skipped !== null ? (
            <Tip
              label={
                <>
                  Skipped: <span className="font-mono">{skipped}</span>
                </>
              }
              className="max-w-xs"
            >
              <button
                type="button"
                aria-label="Skipped files"
                className="inline-flex size-3.5 items-center justify-center border-0 bg-transparent p-0 text-muted-foreground hover:text-foreground"
              >
                <InfoIcon aria-hidden className="size-3.5" />
              </button>
            </Tip>
          ) : null}
          {meta.buckets.map((item) => (
            <span
              key={item.bucket}
              className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap"
            >
              <span aria-hidden>·</span>
              {bucketShowsFileCount(item) ? (
                <span>
                  {DIFF_BUCKET_LABELS[item.bucket]}{" "}
                  <span className="tabular-nums">
                    {item.files} {item.files === 1 ? "file" : "files"}
                  </span>
                </span>
              ) : (
                <span className="inline-flex items-center gap-1">
                  <span>{DIFF_BUCKET_LABELS[item.bucket]}</span>
                  <DiffStat removed={item.removed} added={item.added} />
                </span>
              )}
            </span>
          ))}
          {meta.changes !== undefined ? (
            <>
              <span aria-hidden>·</span>
              <Tip
                label={
                  <>
                    Open the changes since the last review <Kbd>h</Kbd>
                  </>
                }
                className="flex items-center gap-2"
              >
                <span>
                  <HashLink
                    selection={{ kind: "changes" }}
                    onSelect={onSelect}
                    className={cn("text-primary", hashLinkText)}
                  >
                    {since === undefined ? "What changed" : `What changed since ${shortSha(since)}`}
                  </HashLink>
                </span>
              </Tip>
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
      {lookFor.length > 0 ? (
        <BriefField kicker="Things to check">
          <ul className="m-0 list-none space-y-3 p-0">
            {lookFor.map((text, index) => (
              <LookForItem
                key={lookForKey(index)}
                text={text}
                index={index}
                focusKey={focusClaimKey}
              />
            ))}
          </ul>
        </BriefField>
      ) : null}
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
  return singleColumn ? (
    <div className={rootClass}>
      <div className="mx-auto max-w-[42rem]">{brief}</div>
    </div>
  ) : (
    <SplitOverview className={rootClass} brief={brief} groupList={groupList} />
  );
}

/** The brief in a sticky column beside the group list. */
function SplitOverview({
  className,
  brief,
  groupList,
}: {
  className: string;
  brief: ReactNode;
  groupList: ReactNode;
}) {
  const asideRef = useRef<HTMLElement>(null);
  useScrollEdges(asideRef);
  return (
    <div className={className}>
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
          {brief}
        </aside>
        <div
          className={cn(
            splitMain,
            contentColumn,
            "mt-8 @min-[60rem]/review:mt-0 @min-[60rem]/review:max-w-none",
          )}
        >
          <h2 className={cn("mb-1.5 flex min-h-8 items-center", labelText)}>Groups</h2>
          {groupList}
        </div>
      </div>
    </div>
  );
}

function OverviewGroupRow({
  group,
  orderIndex,
  needs,
}: {
  group: ReviewMeta["groups"][number];
  orderIndex: number;
  needs: string[];
}) {
  const { viewedKeys, onSelect, onOpenAttention, onSetViewed } = useReview();
  const [attentionOpen, setAttentionOpen] = useState(false);
  const groupFiles = groupReadingFiles(group);
  const reading = readingStatus(groupFiles, viewedKeys);
  const done = reading !== null && reading.left === 0;
  const fileCount = groupFiles.length;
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
              onSelect={() => onSelect({ kind: "group", id: group.id })}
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
                files={groupFiles}
                viewedKeys={viewedKeys}
                groupTitle={group.title}
                onChange={onSetViewed}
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
