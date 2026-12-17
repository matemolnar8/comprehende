import type { KeyboardEvent, MouseEvent, ReactNode } from "react";
import { isLinePinned, sourceUrl } from "../../schema/source.ts";
import type { Source } from "../../schema/types.ts";
import { ArrowUpRightIcon } from "lucide-react";
import { cn } from "../lib/utils.ts";
import { HoverCard, HoverCardContent, HoverCardTrigger } from "@/components/ui/hover-card.tsx";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip.tsx";
import { SOURCE_KIND_ICON, SOURCE_KIND_LABEL } from "../lib/source-display.ts";

export function SourceCite(props: {
  source: Source;
  stale?: boolean;
  onCite?: (source: Source) => void;
  children: ReactNode;
}) {
  const { source, stale = false, onCite, children } = props;
  const Icon = SOURCE_KIND_ICON[source.kind];
  const jump = isLinePinned(source);
  const className = cn(
    "cursor-pointer font-medium whitespace-nowrap text-primary underline-offset-2 hover:underline",
    stale && "text-warn",
  );

  const url = sourceUrl(source);
  const cite = jump
    ? onCite === undefined
      ? undefined
      : () => onCite(source)
    : url === undefined
      ? undefined
      : () => window.open(url, "_blank", "noopener,noreferrer");

  // Cites sit inside group links: a nested <a> or <button> is invalid, so this stays a span.
  const activate = (event: MouseEvent | KeyboardEvent) => {
    event.preventDefault();
    event.stopPropagation();
    cite?.();
  };

  return (
    <HoverCard openDelay={300} closeDelay={150}>
      <HoverCardTrigger asChild>
        <span
          role={cite === undefined ? undefined : "link"}
          tabIndex={0}
          className={className}
          onClick={activate}
          onKeyDown={(event) => {
            if (event.key === "Enter" && !event.repeat) {
              activate(event);
            }
          }}
        >
          <Icon aria-hidden className="mr-0.5 inline-block size-3.5 align-[-0.15em]" />
          {children}
          <span className="sr-only">
            {" "}
            ({SOURCE_KIND_LABEL[source.kind]}: {source.label})
          </span>
        </span>
      </HoverCardTrigger>
      <HoverCardContent className="w-auto max-w-sm space-y-1 px-3 py-2 text-xs shadow-card">
        <p className="flex items-center gap-1.5 text-xs font-medium text-muted-foreground">
          <Icon aria-hidden className="size-3.5" />
          {SOURCE_KIND_LABEL[source.kind]}
        </p>
        <p className="font-medium text-foreground">{source.label}</p>
        {source.gist !== undefined ? <p className="text-muted-foreground">{source.gist}</p> : null}
        {stale ? (
          <p className="text-warn">This source id is missing from the review document.</p>
        ) : null}
        {url !== undefined ? (
          <a
            className="inline-flex items-center gap-0.5 text-primary hover:underline"
            href={url}
            target="_blank"
            rel="noreferrer"
          >
            Open
            <ArrowUpRightIcon className="size-3" />
          </a>
        ) : null}
      </HoverCardContent>
    </HoverCard>
  );
}

export function StaleCite(props: { children: ReactNode }) {
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <span className="text-warn">{props.children}</span>
      </TooltipTrigger>
      <TooltipContent>Unknown source. The id is not in the review document.</TooltipContent>
    </Tooltip>
  );
}
