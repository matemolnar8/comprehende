import { useRef, type CSSProperties } from "react";
import { REVIEW_BUCKETS } from "../../api/types.ts";
import { basename, padIndex, type AttentionKind } from "../../schema/types.ts";
import { Badge } from "@/components/ui/badge.tsx";
import { colorIndexByGroupId, groupOrderIndex, isMixedReview, partColor } from "../lib/parts.ts";
import { useReview } from "../lib/review-ctx.tsx";
import { useScrollEdges } from "../lib/scroll-edges.ts";
import type { Selection } from "../lib/selection.ts";
import { cn } from "../lib/utils.ts";
import { groupReadingFiles, readingStatus, type ReadingFile } from "../lib/viewed-files.ts";
import { ATTENTION_TITLES, AttentionMark } from "./Attention.tsx";
import { HashLink } from "./HashLink.tsx";
import { scrollFade, scrollFadeBottom } from "./Kicker.tsx";
import { ReadingMark } from "./ReadingMark.tsx";
import styles from "./Sidebar.module.css";

type ChangeMark = "New" | "Updated";

export function Sidebar({
  compact,
  className,
  onPick,
}: {
  compact?: boolean;
  className?: string;
  onPick?: (selection: Selection) => void;
}) {
  const { meta, selection, parts, viewedKeys, onSelect: defaultSelect } = useReview();
  const onSelect = onPick ?? defaultSelect;
  const mixed = isMixedReview(parts);
  const colors = mixed ? colorIndexByGroupId(parts) : new Map<string, number>();
  const byId = new Map(meta.groups.map((group) => [group.id, group]));
  const changeMarks = new Map(
    (meta.changes?.groups ?? []).flatMap((group): [string, ChangeMark][] => {
      if (group.state === "removed") return [];
      return [[group.id, group.state === "added" ? "New" : "Updated"]];
    }),
  );
  const lookForCount = meta.document.lookFor?.length ?? 0;
  const overviewNote = [
    `${meta.groups.length} ${meta.groups.length === 1 ? "group" : "groups"}`,
    lookForCount > 0 ? `${lookForCount} ${lookForCount === 1 ? "thing" : "things"} to check` : null,
  ]
    .filter((entry) => entry !== null)
    .join(" · ");
  const changedGroups = meta.changes?.groups.length ?? 0;
  const bucketActive =
    selection?.kind === REVIEW_BUCKETS.unassigned || selection?.kind === REVIEW_BUCKETS.lockfiles;
  const hasBuckets = meta.unassigned.hunkCount > 0 || meta.lockfiles.fileCount > 0;
  const scrollRef = useRef<HTMLDivElement>(null);
  useScrollEdges(scrollRef);

  return (
    <nav className={cn("flex h-full min-h-0 flex-col bg-card", className)}>
      <div
        ref={scrollRef}
        className={cn(
          "relative min-h-0 flex-1 overflow-auto",
          mixed ? scrollFadeBottom : scrollFade,
          compact ? "pb-8" : "pb-10",
        )}
      >
        {bucketActive ? null : <span className={styles.selection} aria-hidden />}
        <ul className={cn("mb-5 list-none p-0", compact ? "pt-3" : "pt-5")}>
          <li>
            <SidebarItem
              active={selection?.kind === "overview"}
              selection={{ kind: "overview" }}
              title="Overview"
              note={overviewNote}
              viewedKeys={viewedKeys}
              onSelect={onSelect}
            />
          </li>
          {meta.changes !== undefined ? (
            <li>
              <SidebarItem
                active={selection?.kind === "changes"}
                selection={{ kind: "changes" }}
                title="What changed"
                note={
                  changedGroups > 0
                    ? `${changedGroups} ${changedGroups === 1 ? "group" : "groups"} changed`
                    : "Since the last review"
                }
                viewedKeys={viewedKeys}
                onSelect={onSelect}
              />
            </li>
          ) : null}
        </ul>
        <ul className="m-0 list-none p-0">
          {parts.map((part) => {
            const firstId = part.groupIds[0];
            return (
              <li
                key={part.groupIds.join("\0")}
                className={cn(
                  mixed && "mb-4 last:mb-0",
                  mixed && part.title === undefined && "-mt-3",
                )}
              >
                {mixed && part.title !== undefined && firstId !== undefined ? (
                  <HashLink
                    selection={{ kind: "group", id: firstId }}
                    onSelect={onSelect}
                    className="sticky top-0 z-10 mb-1 flex w-full items-center gap-2 bg-card px-[18px] py-1 text-left text-xs leading-[1.45] font-semibold text-muted-foreground hover:text-foreground min-[800px]:px-6"
                    ariaLabel={`Open part ${part.title}`}
                  >
                    <span
                      aria-hidden
                      className="size-2 shrink-0 rounded-full"
                      style={{ backgroundColor: partColor(part.colorIndex) }}
                    />
                    <span className="min-w-0 truncate">{part.title}</span>
                  </HashLink>
                ) : null}
                <ul className="m-0 list-none p-0">
                  {part.groupIds.map((id) => {
                    const group = byId.get(id);
                    if (group === undefined) return null;
                    return (
                      <li key={group.id}>
                        <SidebarItem
                          active={selection?.kind === "group" && selection.id === group.id}
                          selection={{ kind: "group", id: group.id }}
                          index={padIndex(groupOrderIndex(parts, group.id))}
                          title={group.title}
                          files={groupReadingFiles(group)}
                          stale={group.staleCount}
                          attention={group.attention?.kind}
                          change={changeMarks.get(group.id)}
                          colorIndex={colors.get(group.id)}
                          viewedKeys={viewedKeys}
                          onSelect={onSelect}
                        />
                      </li>
                    );
                  })}
                </ul>
              </li>
            );
          })}
        </ul>
      </div>
      {hasBuckets ? (
        <ul className="m-0 shrink-0 list-none border-t border-border p-0 py-2">
          {meta.unassigned.hunkCount > 0 ? (
            <li>
              <SidebarItem
                active={selection?.kind === REVIEW_BUCKETS.unassigned}
                selection={{ kind: REVIEW_BUCKETS.unassigned }}
                title="Unassigned"
                files={groupReadingFiles(meta.unassigned)}
                pinned
                viewedKeys={viewedKeys}
                onSelect={onSelect}
              />
            </li>
          ) : null}
          {meta.lockfiles.fileCount > 0 ? (
            <li>
              <SidebarItem
                active={selection?.kind === REVIEW_BUCKETS.lockfiles}
                selection={{ kind: REVIEW_BUCKETS.lockfiles }}
                title="Lockfiles"
                files={groupReadingFiles(meta.lockfiles)}
                pinned
                viewedKeys={viewedKeys}
                onSelect={onSelect}
              />
            </li>
          ) : null}
        </ul>
      ) : null}
    </nav>
  );
}

function SidebarItem({
  active,
  selection,
  title,
  files = [],
  note,
  stale = 0,
  attention,
  change,
  index,
  pinned,
  colorIndex,
  viewedKeys,
  onSelect,
}: {
  active: boolean;
  selection: Selection;
  title: string;
  files?: readonly ReadingFile[];
  note?: string;
  stale?: number;
  attention?: AttentionKind;
  change?: ChangeMark;
  index?: string;
  pinned?: boolean;
  colorIndex?: number;
  viewedKeys: ReadonlySet<string>;
  onSelect: (selection: Selection) => void;
}) {
  const reading = readingStatus(files, viewedKeys);
  let strand: string | undefined;
  if (colorIndex !== undefined) {
    strand = partColor(colorIndex);
  } else if (pinned) {
    strand = "var(--muted-foreground)";
  }
  const done = reading !== null && reading.left === 0;
  const [firstFile] = files;
  const label = [
    title,
    change?.toLowerCase(),
    files.length > 0 ? `${files.length} ${files.length === 1 ? "file" : "files"}` : undefined,
    note,
    stale > 0 ? `${stale} stale` : undefined,
    attention !== undefined ? ATTENTION_TITLES[attention] : undefined,
    reading?.filesLabel,
  ]
    .filter((entry): entry is string => entry !== undefined)
    .join(", ");

  return (
    <HashLink
      selection={selection}
      onSelect={onSelect}
      ariaLabel={label}
      ariaCurrent={active ? "page" : undefined}
      className={cn(
        "group relative z-1 mx-2 mb-0.5 flex h-auto w-[calc(100%-16px)] min-w-0 items-start justify-start gap-2 rounded-md px-2.5 py-1.5 text-left font-normal whitespace-normal no-underline min-[800px]:mx-3 min-[800px]:w-[calc(100%-24px)] min-[800px]:gap-2.5 min-[800px]:px-3 min-[800px]:py-2",
        !active && "hover:bg-accent/60",
        active && "text-foreground",
        active && (pinned ? "bg-accent" : styles.itemActive),
      )}
    >
      {colorIndex !== undefined || active ? (
        <span
          className="pointer-events-none absolute inset-y-2 left-0 z-1 w-[3px] rounded-full bg-[var(--strand,var(--primary))]"
          style={strand !== undefined ? ({ "--strand": strand } as CSSProperties) : undefined}
          aria-hidden
        />
      ) : null}
      {index !== undefined ? (
        <span className="mt-px w-5 shrink-0 text-xs leading-5 text-muted-foreground tabular-nums">
          {index}
        </span>
      ) : null}
      <span className="min-w-0 flex-1 text-left">
        <span className="flex min-w-0 items-start gap-2">
          <span
            className={cn(
              "min-w-0 flex-1 text-sm leading-5",
              done && !active && "text-muted-foreground",
            )}
          >
            {title}
            {change !== undefined ? (
              <Badge
                variant={change === "New" ? "new" : "changed"}
                size="sm"
                className="ml-2 translate-y-[-1px] align-middle"
              >
                {change}
              </Badge>
            ) : null}
          </span>
          {reading !== null ? (
            <ReadingMark files={files} viewed={viewedKeys} className="leading-5" />
          ) : null}
          {attention !== undefined ? <AttentionMark kind={attention} side="right" /> : null}
        </span>
        {firstFile !== undefined ? (
          <span
            className="mt-0.5 flex min-w-0 items-baseline gap-1.5 font-mono text-xs leading-snug text-foreground/70"
            aria-hidden
          >
            <span className="min-w-0 truncate">{basename(firstFile.path)}</span>
            {files.length > 1 ? (
              <span className="shrink-0 font-sans">
                +{files.length - 1} {files.length === 2 ? "file" : "files"}
              </span>
            ) : null}
          </span>
        ) : null}
        {note !== undefined ? (
          <span className="mt-0.5 block text-xs leading-snug text-muted-foreground">{note}</span>
        ) : null}
        {stale > 0 ? (
          <span className="mt-1 block text-xs leading-snug text-warn">
            {stale} {stale === 1 ? "stale hunk" : "stale hunks"}
          </span>
        ) : null}
      </span>
    </HashLink>
  );
}
