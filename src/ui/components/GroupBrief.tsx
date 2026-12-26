import { useId, useState, type ReactNode } from "react";
import { padIndex } from "../../schema/types.ts";
import type { ReviewMeta } from "../api.ts";
import { Collapsible, CollapsibleContent } from "@/components/ui/collapsible.tsx";
import { cn } from "@/lib/utils.ts";
import { askAgentPrompt } from "../lib/agent-targets.ts";
import { hyphenRuns } from "../lib/inline-md.ts";
import { useNarrow } from "../lib/narrow.ts";
import {
  groupOrderIndex,
  groupParts,
  isMixedReview,
  storyNav,
  type Part,
  type StoryHop,
} from "../lib/parts.ts";
import { useReview } from "../lib/review-ctx.tsx";
import { groupReadingFiles } from "../lib/viewed-files.ts";
import { AskAgent } from "./AskAgent.tsx";
import { AttentionAlert } from "./Attention.tsx";
import { HashLink, hashLinkText } from "./HashLink.tsx";
import { InlineMd } from "./InlineMd.tsx";
import { blockGap, briefProse, briefRows, DisclosureToggle, Kicker, labelText } from "./Kicker.tsx";
import { SourceList } from "./SourceList.tsx";
import { GroupViewedToggle } from "./ViewedToggle.tsx";
import { useTextComments } from "./YourComments.tsx";

/* Plain strings: tailwind-merge reads text-title-* as a colour and drops it next to text-foreground. */
const TITLE_SIZE = {
  page: "text-title-sm min-[800px]:text-title",
  overview: "text-title-sm min-[800px]:text-title-md",
};

function BriefKicker({ kicker, extra }: { kicker?: ReactNode; extra?: ReactNode }) {
  if (kicker === undefined) return null;
  if (extra !== undefined) {
    return (
      <div className="mb-2 flex items-start justify-between gap-3">
        <Kicker className="min-h-8 content-center">{kicker}</Kicker>
        {extra}
      </div>
    );
  }
  return <Kicker className="mb-2">{kicker}</Kicker>;
}

export function Brief({
  kicker,
  title,
  titleSize = "page",
  children,
  className,
  kickerExtra,
}: {
  kicker?: ReactNode;
  title: string;
  titleSize?: keyof typeof TITLE_SIZE;
  children?: ReactNode;
  className?: string;
  kickerExtra?: ReactNode;
}) {
  return (
    <div className={className}>
      <BriefKicker kicker={kicker} extra={kickerExtra} />
      <h1
        className={`mb-3 font-display tracking-[-0.015em] text-balance text-foreground ${TITLE_SIZE[titleSize]}`}
      >
        {hyphenRuns(title).map((run, index) =>
          run.hyphenated ? (
            <span key={index} className="whitespace-nowrap">
              {run.text}
            </span>
          ) : (
            run.text
          ),
        )}
      </h1>
      {children}
    </div>
  );
}

export function BriefField({
  kicker,
  kickerId,
  children,
  className,
  action,
}: {
  kicker: string;
  kickerId?: string;
  children: ReactNode;
  className?: string;
  /** A control at the end of the heading row, such as a comment button. */
  action?: ReactNode;
}) {
  const generatedId = useId();
  const id = kickerId ?? generatedId;
  const heading = (
    <h2 id={id} className={cn("mb-1", labelText)}>
      {kicker}
    </h2>
  );
  return (
    <section className={cn(blockGap, className)} aria-labelledby={id}>
      {action === undefined ? (
        heading
      ) : (
        <div className="flex items-start justify-between gap-2">
          {heading}
          {action}
        </div>
      )}
      <div className="min-w-0">{children}</div>
    </section>
  );
}

export function GroupBrief({ group }: { group: ReviewMeta["groups"][number] }) {
  const { meta, viewedKeys, onSetViewed, onSelect, focusClaimKey } = useReview();
  const groupFiles = groupReadingFiles(group);
  const parts = groupParts(meta.groups);
  const index = groupOrderIndex(parts, group.id);
  const nav = storyNav(meta.groups, group.id);
  const partTitle = isMixedReview(parts) ? group.part : undefined;
  const label = `${padIndex(index)} ${group.title}`;
  const narrow = useNarrow();
  const [questionsOpen, setQuestionsOpen] = useState(false);
  const questionsHeadingId = useId();
  const onOpenGroup = (id: string) => onSelect({ kind: "group", id });

  const questionList = (
    <ul className={briefRows}>
      {group.questions.map((question, questionIndex) => (
        <li
          key={questionIndex}
          className="flex items-start justify-between gap-3 py-2 first:pt-0 last:pb-0 min-[800px]:gap-4"
        >
          <p className={briefProse}>
            <InlineMd text={question} />
          </p>
          <div className="-mt-1 shrink-0">
            <AskAgent prompt={askAgentPrompt({ group: group.id }, question)} scope="question" />
          </div>
        </li>
      ))}
    </ul>
  );

  let questionsSection: ReactNode = null;
  if (group.questions.length > 0) {
    questionsSection = narrow ? (
      <section className={blockGap} aria-labelledby={questionsHeadingId}>
        <Collapsible open={questionsOpen} onOpenChange={setQuestionsOpen}>
          <h2 id={questionsHeadingId} className={cn(labelText, questionsOpen && "mb-1")}>
            <DisclosureToggle label="Questions" count={group.questions.length} />
          </h2>
          <CollapsibleContent>{questionList}</CollapsibleContent>
        </Collapsible>
      </section>
    ) : (
      <BriefField kicker="Questions">{questionList}</BriefField>
    );
  }

  return (
    <Brief
      kicker={partTitle !== undefined ? `${padIndex(index)} · ${partTitle}` : padIndex(index)}
      title={group.title}
      kickerExtra={<AskAgent prompt={askAgentPrompt({ group: group.id })} scope="group" />}
    >
      {groupFiles.length > 0 ? (
        <div className="mb-4 flex items-center">
          <GroupViewedToggle
            files={groupFiles}
            viewedKeys={viewedKeys}
            groupTitle={group.title}
            onChange={onSetViewed}
          />
        </div>
      ) : null}
      <div>
        <ProseField
          kicker="Why"
          text={group.why}
          commentKey={`group:${group.id}:why`}
          commentLabel={`${label} · Why`}
        />
        <ProseField
          kicker="What"
          text={group.summary}
          commentKey={`group:${group.id}:what`}
          commentLabel={`${label} · What`}
        />
        {group.attention !== undefined ? (
          <AttentionAlert
            groupId={group.id}
            groupLabel={label}
            attention={group.attention}
            focusKey={focusClaimKey}
          />
        ) : null}
        {questionsSection}
        <SourceList
          ids={group.sources}
          sources={meta.document.sources ?? []}
          trailing={
            nav.dependsOn.length > 0 || nav.dependents.length > 0 ? (
              <>
                <HopList
                  label="Depends on"
                  hops={nav.dependsOn}
                  parts={parts}
                  onOpenGroup={onOpenGroup}
                />
                <HopList
                  label="Needed by"
                  hops={nav.dependents}
                  parts={parts}
                  onOpenGroup={onOpenGroup}
                />
              </>
            ) : undefined
          }
        />
        {group.staleCount > 0 ? (
          <p className={cn(briefProse, "mt-3 text-warn")}>
            {group.staleCount} hunk ref{group.staleCount === 1 ? "" : "s"} no longer match live git.
            Git wins; the pointer is flagged, not replaced.
          </p>
        ) : null}
      </div>
    </Brief>
  );
}

/** A prose field the user can comment on. It is hidden when the text is empty, as in a skeleton review. */
export function ProseField(props: {
  kicker: string;
  text: string | undefined;
  kickerId?: string;
  commentKey: string;
  commentLabel: string;
}) {
  return props.text?.trim() ? <ProseBody {...props} text={props.text} /> : null;
}

function ProseBody(props: {
  kicker: string;
  text: string;
  kickerId?: string;
  commentKey: string;
  commentLabel: string;
}) {
  const comments = useTextComments({
    kind: "text",
    key: props.commentKey,
    label: props.commentLabel,
    quote: props.text,
  });
  return (
    <BriefField kicker={props.kicker} kickerId={props.kickerId} action={comments.button}>
      <p className={briefProse}>
        <InlineMd text={props.text} />
      </p>
      {comments.thread}
    </BriefField>
  );
}

function HopList({
  label,
  hops,
  parts,
  onOpenGroup,
}: {
  label: string;
  hops: StoryHop[];
  parts: Part[];
  onOpenGroup: (id: string) => void;
}) {
  if (hops.length === 0) return null;
  return (
    <p className="m-0 flex min-w-0 items-baseline gap-1.5 text-[13px] leading-[1.45]">
      <span className="shrink-0 text-muted-foreground">{label}</span>
      <span className="min-w-0">
        {hops.map((hop, index) => {
          const orderIndex = groupOrderIndex(parts, hop.id);
          return (
            <span key={hop.id}>
              {index > 0 ? ", " : ""}
              <HashLink
                selection={{ kind: "group", id: hop.id }}
                onSelect={() => onOpenGroup(hop.id)}
                className={`text-primary ${hashLinkText}`}
              >
                {orderIndex > 0 ? `${padIndex(orderIndex)} ${hop.title}` : hop.title}
              </HashLink>
            </span>
          );
        })}
      </span>
    </p>
  );
}
