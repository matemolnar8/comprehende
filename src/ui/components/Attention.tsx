import { useId } from "react";
import {
  ChevronDownIcon,
  FileSignatureIcon,
  LightbulbIcon,
  ScaleIcon,
  TriangleAlertIcon,
  type LucideIcon,
} from "lucide-react";
import type { Attention, AttentionKind } from "../../schema/types.ts";
import { cn } from "@/lib/utils.ts";
import { attentionKey } from "../lib/claims.ts";
import { useClaimFocus } from "../lib/use-claim-focus.ts";
import { InlineMd } from "./InlineMd.tsx";
import { useTextComments } from "./YourComments.tsx";
import { Tooltip, TooltipContent, TooltipTrigger } from "./ui/tooltip.tsx";
import { blockGap, briefProse, labelText } from "./Kicker.tsx";

export const ATTENTION_TITLES: Record<AttentionKind, string> = {
  contract: "A contract to check",
  tradeoff: "A tradeoff to weigh",
  product: "A product call",
  risk: "A risk to judge",
};

const ATTENTION_SHORT: Record<AttentionKind, string> = {
  contract: "Contract",
  tradeoff: "Tradeoff",
  product: "Product call",
  risk: "Risk",
};

const ATTENTION_ICONS: Record<AttentionKind, LucideIcon> = {
  contract: FileSignatureIcon,
  tradeoff: ScaleIcon,
  product: LightbulbIcon,
  risk: TriangleAlertIcon,
};

export function AttentionAlert(props: {
  groupId: string;
  /** "03 Title": names the group in a comment on this attention. */
  groupLabel: string;
  attention: Attention;
  focusKey?: string;
}) {
  const { groupId, attention, focusKey } = props;
  const comments = useTextComments({
    kind: "text",
    key: `group:${groupId}:attention`,
    label: `${props.groupLabel} · ${ATTENTION_SHORT[attention.kind]}`,
    quote: attention.note,
  });
  const key = attentionKey(groupId);
  const headingId = useId();
  useClaimFocus(focusKey === key ? key : undefined);
  const Icon = ATTENTION_ICONS[attention.kind];
  return (
    <section
      role="note"
      aria-labelledby={headingId}
      data-claim={key}
      aria-current={focusKey === key ? "location" : undefined}
      className={cn(
        "rounded-md border border-warn/30 bg-warn/[0.06] px-3 py-2.5",
        blockGap,
        focusKey === key && "ring-2 ring-warn/40",
      )}
    >
      <div className="mb-1 flex items-start justify-between gap-2">
        <h2 id={headingId} className={cn("flex items-center gap-1.5", labelText, "text-warn")}>
          <Icon aria-hidden className="size-3.5 shrink-0" />
          {ATTENTION_TITLES[attention.kind]}
        </h2>
        {comments.button}
      </div>
      <p className={briefProse}>
        <InlineMd text={attention.note} />
      </p>
      {comments.thread}
    </section>
  );
}

/** The attention glyph and its kind as a word: on Overview rows and in the sidebar. */
export function AttentionMark(props: { kind: AttentionKind; side?: "top" | "right" }) {
  const title = ATTENTION_TITLES[props.kind];
  const Icon = ATTENTION_ICONS[props.kind];
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <span
          role="img"
          aria-label={title}
          className="flex h-5 shrink-0 items-center gap-1 text-xs font-medium text-warn"
        >
          <Icon aria-hidden className="size-3.5" />
          {ATTENTION_SHORT[props.kind]}
        </span>
      </TooltipTrigger>
      <TooltipContent side={props.side}>{title}</TooltipContent>
    </Tooltip>
  );
}

/** Interactive attention mark for Overview rows: toggles a collapsed-by-default inline preview. */
export function AttentionToggle(props: {
  kind: AttentionKind;
  open: boolean;
  controls: string;
  onToggle: () => void;
}) {
  const title = ATTENTION_TITLES[props.kind];
  const Icon = ATTENTION_ICONS[props.kind];
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <button
          type="button"
          aria-expanded={props.open}
          aria-controls={props.open ? props.controls : undefined}
          aria-label={title}
          onClick={props.onToggle}
          className="group/att inline-flex h-5 shrink-0 items-center border-0 bg-transparent p-0 text-xs font-medium text-warn outline-none focus-visible:ring-2 focus-visible:ring-ring/50 max-[799px]:-my-3 max-[799px]:min-h-11"
        >
          <span
            className={cn(
              "inline-flex items-center gap-1 rounded-sm px-1 py-0.5 transition-colors duration-[var(--motion)] ease-[var(--motion-ease)] group-hover/att:bg-warn/10",
              props.open && "bg-warn/10",
            )}
          >
            <Icon aria-hidden className="size-3.5 shrink-0" />
            <span>{ATTENTION_SHORT[props.kind]}</span>
            <ChevronDownIcon
              aria-hidden
              className={cn(
                "size-3 shrink-0 opacity-70 transition-transform duration-[var(--motion)] ease-[var(--motion-ease)]",
                !props.open && "-rotate-90",
              )}
            />
          </span>
        </button>
      </TooltipTrigger>
      <TooltipContent>
        {props.open ? `Hide ${title.toLowerCase()}` : `${title} — preview`}
      </TooltipContent>
    </Tooltip>
  );
}
