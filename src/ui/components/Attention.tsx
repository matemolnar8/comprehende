import { useId, type ComponentProps } from "react";
import {
  ChevronDownIcon,
  FileSignatureIcon,
  LightbulbIcon,
  ScaleIcon,
  TriangleAlertIcon,
  type LucideIcon,
} from "lucide-react";
import type { Attention, AttentionKind } from "../../schema/types.ts";
import { attentionKey, useClaimFocus } from "../lib/claims.ts";
import { cn } from "../lib/utils.ts";
import { InlineMd } from "./InlineMd.tsx";
import { blockGap, briefProse, labelText } from "./Kicker.tsx";
import { Tip } from "./ui/tooltip.tsx";
import { useTextComments } from "./YourComments.tsx";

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

export function AttentionAlert({
  groupId,
  groupLabel,
  attention,
  focusKey,
}: {
  groupId: string;
  groupLabel: string;
  attention: Attention;
  focusKey?: string;
}) {
  const comments = useTextComments({
    kind: "text",
    key: `group:${groupId}:attention`,
    label: `${groupLabel} · ${ATTENTION_SHORT[attention.kind]}`,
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

export function AttentionMark({ kind, side }: { kind: AttentionKind; side?: "top" | "right" }) {
  const title = ATTENTION_TITLES[kind];
  const Icon = ATTENTION_ICONS[kind];
  return (
    <Tip label={title} side={side}>
      <span
        role="img"
        aria-label={title}
        className="flex h-5 shrink-0 items-center gap-1 text-xs font-medium text-warn"
      >
        <Icon aria-hidden className="size-3.5" />
        {ATTENTION_SHORT[kind]}
      </span>
    </Tip>
  );
}

export function AttentionToggle({
  kind,
  open,
  className,
  ...props
}: { kind: AttentionKind; open: boolean } & Omit<ComponentProps<"button">, "children">) {
  const title = ATTENTION_TITLES[kind];
  const Icon = ATTENTION_ICONS[kind];
  return (
    <Tip label={open ? `Hide ${title.toLowerCase()}` : `${title} — preview`}>
      <button
        type="button"
        aria-label={title}
        className={cn(
          "group/att relative z-10 inline-flex h-5 shrink-0 items-center border-0 bg-transparent p-0 text-xs font-medium text-warn outline-none focus-visible:ring-2 focus-visible:ring-ring/50 max-[799px]:min-h-11",
          className,
        )}
        {...props}
      >
        <span
          className={cn(
            "inline-flex items-center gap-1 rounded-sm px-1 py-0.5 transition-colors duration-[var(--motion)] ease-[var(--motion-ease)] group-hover/att:bg-warn/10",
            open && "bg-warn/10",
          )}
        >
          <Icon aria-hidden className="size-3.5 shrink-0" />
          <span>{ATTENTION_SHORT[kind]}</span>
          <ChevronDownIcon
            aria-hidden
            className={cn(
              "size-3 shrink-0 opacity-70 transition-transform duration-[var(--motion)] ease-[var(--motion-ease)]",
              !open && "-rotate-90",
            )}
          />
        </span>
      </button>
    </Tip>
  );
}
