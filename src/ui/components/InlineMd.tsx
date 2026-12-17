import { Fragment, type KeyboardEvent, type MouseEvent, type ReactNode } from "react";
import { ArrowUpRightIcon } from "lucide-react";
import Markdown, { defaultUrlTransform, type Components } from "react-markdown";
import {
  isLinePinned,
  parseSourceHref,
  SOURCE_HREF_PREFIX,
  sourceUrl,
} from "../../schema/source.ts";
import type { Source } from "../../schema/types.ts";
import { HoverCard, HoverCardContent, HoverCardTrigger } from "@/components/ui/hover-card.tsx";
import { Tip } from "@/components/ui/tooltip.tsx";
import { cn } from "@/lib/utils.ts";
import { codeBreakParts, flattenInline, INLINE_MD_ELEMENTS } from "../lib/inline-md.ts";
import { SOURCE_KIND_ICON, SOURCE_KIND_LABEL } from "../lib/source-display.ts";
import { useSources } from "../lib/sources-context.tsx";

/** Code in prose: mono only, no chip, so a sentence still reads as a sentence. */
const CODE_CLASS = "font-mono text-[0.92em] not-italic";
/** Short tokens such as `--ui` never break. Longer ones break only after `/` or `.`, never mid-name. */
const NOWRAP_MAX = 24;

const urlTransform = (value: string) =>
  value.startsWith(SOURCE_HREF_PREFIX) ? value : defaultUrlTransform(value);

function InlineCode({ children }: { children: ReactNode }) {
  if (typeof children !== "string") {
    return <code className={CODE_CLASS}>{children}</code>;
  }
  const parts = children.length <= NOWRAP_MAX ? [children] : codeBreakParts(children);
  if (parts.length === 1 && children.length > NOWRAP_MAX) {
    return <code className={`${CODE_CLASS} break-all`}>{children}</code>;
  }
  return (
    <code className={`${CODE_CLASS} whitespace-nowrap`}>
      {parts.map((part, index) => (
        <Fragment key={index}>
          {index > 0 ? <wbr /> : null}
          {part}
        </Fragment>
      ))}
    </code>
  );
}

function sourceCiteAction(
  source: Source,
  url: string | undefined,
  onCite: ((source: Source) => void) | undefined,
): (() => void) | undefined {
  if (isLinePinned(source)) {
    return onCite ? () => onCite(source) : undefined;
  }
  if (url) {
    return () => {
      window.open(url, "_blank", "noopener,noreferrer");
    };
  }
  return undefined;
}

export function SourceCite({
  source,
  stale = false,
  onCite,
  children,
}: {
  source: Source;
  stale?: boolean;
  onCite?: (source: Source) => void;
  children: ReactNode;
}) {
  const Icon = SOURCE_KIND_ICON[source.kind];
  const url = sourceUrl(source);
  const cite = sourceCiteAction(source, url, onCite);
  const activate = (event: MouseEvent | KeyboardEvent) => {
    event.preventDefault();
    event.stopPropagation();
    cite?.();
  };
  return (
    <HoverCard openDelay={300} closeDelay={150}>
      <HoverCardTrigger asChild>
        <span
          role={cite ? "link" : undefined}
          tabIndex={0}
          className={cn(
            "cursor-pointer font-medium whitespace-nowrap text-primary underline-offset-2 hover:underline",
            stale && "text-warn",
          )}
          onClick={activate}
          onKeyDown={(event) => {
            if (event.key === "Enter" && !event.repeat) activate(event);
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
        {source.gist ? <p className="text-muted-foreground">{source.gist}</p> : null}
        {stale ? (
          <p className="text-warn">This source id is missing from the review document.</p>
        ) : null}
        {url ? (
          <a
            className="inline-flex items-center gap-0.5 text-primary hover:underline"
            href={url}
            target="_blank"
            rel="noreferrer"
          >
            Open <ArrowUpRightIcon className="size-3" />
          </a>
        ) : null}
      </HoverCardContent>
    </HoverCard>
  );
}

export function InlineMd({ text: rawText }: { text: string }) {
  const text = flattenInline(rawText);
  const sources = useSources();
  if (text === "") return null;
  const components: Components = {
    code: ({ children }) => <InlineCode>{children}</InlineCode>,
    strong: ({ children }) => <strong className="font-semibold">{children}</strong>,
    a: ({ href, children }) => {
      const id = parseSourceHref(href);
      if (id === undefined) {
        return href ? (
          <a href={href} className="text-primary hover:underline" target="_blank" rel="noreferrer">
            {children}
          </a>
        ) : (
          <span>{children}</span>
        );
      }
      const source = sources?.byId.get(id);
      if (source === undefined) {
        return (
          <Tip label="Unknown source. The id is not in the review document.">
            <span className="text-warn">{children}</span>
          </Tip>
        );
      }
      return (
        <SourceCite source={source} onCite={sources?.onCite}>
          {children}
        </SourceCite>
      );
    },
  };
  return (
    <Markdown
      skipHtml
      unwrapDisallowed
      allowedElements={[...INLINE_MD_ELEMENTS]}
      urlTransform={urlTransform}
      components={components}
    >
      {text}
    </Markdown>
  );
}
