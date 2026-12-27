import { ChevronRightIcon } from "lucide-react";
import type {
  ApiAttentionChange,
  ApiGroupChange,
  ApiHunkCounts,
  ApiListChange,
  ApiTextChanges,
} from "../../api/types.ts";
import type { Attention } from "../../schema/types.ts";
import { shortSha } from "../api.ts";
import { Badge } from "@/components/ui/badge.tsx";
import { useReview } from "../lib/review-ctx.tsx";
import type { Selection } from "../lib/selection.ts";
import { cn } from "../lib/utils.ts";
import { ATTENTION_TITLES } from "./Attention.tsx";
import { Brief, BriefField } from "./GroupBrief.tsx";
import { HashLink } from "./HashLink.tsx";
import { InlineMd } from "./InlineMd.tsx";
import { briefProse, contentColumn } from "./Kicker.tsx";

const TEXT_LABELS = { title: "Title", summary: "What", why: "Why" } as const;
const STRIKE = "text-muted-foreground line-through decoration-del/60";
const isEmpty = (change: ApiListChange) => change.added.length === 0 && change.removed.length === 0;

function hunkCountsLabel(counts: ApiHunkCounts): string | null {
  const parts = (["new", "changed", "reformat", "gone"] as const)
    .map((kind) => [kind, counts[kind]] as const)
    .filter(([, count]) => count > 0)
    .map(([kind, count]) => {
      const adjective = kind === "reformat" ? "reformatted" : kind;
      const noun = count === 1 ? "hunk" : "hunks";
      return `${count} ${adjective} ${noun}`;
    });
  return parts.length === 0 ? null : parts.join(" · ");
}

export function Changes() {
  const { meta, onSelect } = useReview();
  const changes = meta.changes;
  if (changes === undefined) return null;
  const summaries = new Map(meta.groups.map((group) => [group.id, group.summary]));
  const since = changes.since.headSha;
  const hunks = changes.hunks === undefined ? null : hunkCountsLabel(changes.hunks);
  const quiet =
    changes.groups.length === 0 &&
    Object.keys(changes.text).length === 0 &&
    isEmpty(changes.lookFor) &&
    isEmpty(changes.sources) &&
    isEmpty(changes.parts);

  return (
    <Brief
      kicker={[since === undefined ? "Since the last review" : `Since ${shortSha(since)}`, hunks]
        .filter((part) => part !== null)
        .join(" · ")}
      title="What changed"
      className={contentColumn}
    >
      <TextFields text={changes.text} />
      <ListField label="Things to check" change={changes.lookFor} />
      <ListField label="Sources" change={changes.sources} />
      <ListField label="Stories" change={changes.parts} />
      {quiet ? (
        <p className={cn(briefProse, "text-muted-foreground")}>The review text is the same.</p>
      ) : null}
      {changes.groups.length > 0 ? (
        <BriefField kicker="Groups">
          <ol className="m-0 list-none divide-y divide-border overflow-hidden rounded-lg border border-border bg-card p-0">
            {changes.groups.map((group) => (
              <GroupChange
                key={`${group.state}\0${group.id}`}
                group={group}
                summary={group.state === "added" ? summaries.get(group.id) : undefined}
                onSelect={onSelect}
              />
            ))}
          </ol>
        </BriefField>
      ) : null}
    </Brief>
  );
}

function GroupChange({
  group,
  summary,
  onSelect,
}: {
  group: ApiGroupChange;
  summary?: string;
  onSelect: (selection: Selection) => void;
}) {
  const hunks = group.hunks === undefined ? null : hunkCountsLabel(group.hunks);
  const removed = group.state === "removed";
  const heading = (
    <span className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
      <strong className={cn("font-medium", removed ? STRIKE : "text-foreground")}>
        {group.title}
      </strong>
      {group.state === "added" ? (
        <Badge variant="new" size="sm">
          New group
        </Badge>
      ) : null}
      {removed ? (
        <Badge variant="neutral" size="sm">
          Removed
        </Badge>
      ) : null}
      {hunks !== null ? (
        <span className="text-xs font-medium text-muted-foreground">{hunks}</span>
      ) : null}
    </span>
  );
  return (
    <li>
      {removed ? (
        <div className="px-4 py-3">{heading}</div>
      ) : (
        <HashLink
          selection={{ kind: "group", id: group.id }}
          onSelect={onSelect}
          className="flex items-start gap-3 px-4 py-3 transition-colors duration-[var(--motion)] ease-[var(--motion-ease)] hover:bg-accent/60"
        >
          <span className="min-w-0 flex-1">
            {heading}
            {summary?.trim() ? (
              <span className={cn(briefProse, "mt-1 block text-muted-foreground")}>
                <InlineMd text={summary} />
              </span>
            ) : null}
          </span>
          <ChevronRightIcon aria-hidden className="mt-0.5 size-4 shrink-0 text-muted-foreground" />
        </HashLink>
      )}
      {group.state !== "removed" ? (
        <div className="px-4 pb-3 empty:hidden">
          {group.state === "kept" ? <TextFields text={group.text} /> : null}
          {group.attention !== undefined ? <AttentionField change={group.attention} /> : null}
          <ListField label="Questions" change={group.questions} />
          <ListField label="Agent focus" change={group.focus} />
          <ListField label="Notes" change={group.notes} />
          <ListField label="File notes" change={group.fileNotes} />
          {group.state === "kept" ? <ListField label="Files" change={group.files} mono /> : null}
        </div>
      ) : null}
    </li>
  );
}

function TextFields({ text }: { text: ApiTextChanges }) {
  return (["title", "summary", "why"] as const).map((key) => {
    const change = text[key];
    if (change === undefined) return null;
    return (
      <BriefField key={key} kicker={TEXT_LABELS[key]}>
        {change.before !== "" ? (
          <p className={cn(briefProse, STRIKE)}>
            <InlineMd text={change.before} />
          </p>
        ) : null}
        {change.after !== "" ? (
          <p className={cn(briefProse, change.before !== "" && "mt-1")}>
            <InlineMd text={change.after} />
          </p>
        ) : null}
      </BriefField>
    );
  });
}

function AttentionField({ change: { before, after } }: { change: ApiAttentionChange }) {
  const renderLine = (attention: Attention, removed?: boolean, className?: string) => (
    <p className={cn(briefProse, removed && STRIKE, className)}>
      <span className={cn("mr-2 text-xs font-medium", !removed && "text-warn")}>
        {ATTENTION_TITLES[attention.kind]}
      </span>{" "}
      <InlineMd text={attention.note} />
    </p>
  );
  return (
    <BriefField kicker="Attention">
      {before !== null ? renderLine(before, true) : null}
      {after !== null ? renderLine(after, false, before !== null ? "mt-1" : undefined) : null}
    </BriefField>
  );
}

function ListField({
  label,
  change,
  mono = false,
}: {
  label: string;
  change: ApiListChange;
  mono?: boolean;
}) {
  if (isEmpty(change)) return null;
  const rows: (readonly ["+" | "−", string])[] = [
    ...change.added.map((item) => ["+", item] as const),
    ...change.removed.map((item) => ["−", item] as const),
  ];
  return (
    <BriefField kicker={label}>
      <ul className="m-0 flex list-none flex-col gap-1 p-0">
        {rows.map(([sign, item]) => (
          <li
            key={`${sign}${item}`}
            className={cn(
              "grid grid-cols-[1rem_minmax(0,1fr)] items-baseline",
              sign === "−" && "text-muted-foreground",
            )}
          >
            <span
              aria-label={sign === "+" ? "added" : "removed"}
              className={sign === "+" ? "text-add" : "text-del"}
            >
              {sign}
            </span>
            <span className={cn(briefProse, mono && "font-mono text-xs", sign === "−" && STRIKE)}>
              {mono ? item : <InlineMd text={item} />}
            </span>
          </li>
        ))}
      </ul>
    </BriefField>
  );
}
