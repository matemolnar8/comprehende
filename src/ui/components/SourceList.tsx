import { useId, useState, type ReactNode } from "react";
import { sourceUrl } from "../../schema/source.ts";
import type { Source } from "../../schema/types.ts";
import { Collapsible, CollapsibleContent } from "@/components/ui/collapsible.tsx";
import { cn } from "@/lib/utils.ts";
import { partColor, type Part } from "../lib/parts.ts";
import { SOURCE_KIND_ICON, SOURCE_KIND_LABEL } from "../lib/source-display.ts";
import { useSources } from "../lib/sources-context.tsx";
import { HashLink, hashLinkText } from "./HashLink.tsx";
import { blockGap, briefRows, DisclosureToggle, labelText } from "./Kicker.tsx";

const gistText = "block text-pretty leading-[1.5] text-foreground";

export function SourceList({
  ids,
  sources,
  mixed = false,
  parts = [],
  className,
  trailing,
}: {
  ids: readonly string[];
  sources: readonly Source[];
  mixed?: boolean;
  parts?: Part[];
  className?: string;
  trailing?: ReactNode;
}) {
  const handle = useSources();
  const byId = new Map(sources.map((source) => [source.id, source]));
  const rows = ids.flatMap((id) => byId.get(id) ?? []);
  const [open, setOpen] = useState(false);
  const headingId = useId();
  if (rows.length === 0 && trailing === undefined) return null;

  return (
    <section className={cn(blockGap, className)} aria-labelledby={headingId}>
      {rows.length > 0 ? (
        <Collapsible open={open} onOpenChange={setOpen}>
          <h2 id={headingId} className={cn(labelText, open && "mb-1")}>
            <DisclosureToggle label="Sources" count={rows.length} />
          </h2>
          <CollapsibleContent>
            {/* Gist line, meta line, and row padding, three times. */}
            <ul
              className={cn(
                briefRows,
                "max-h-[calc(3*4.25em)] overflow-y-auto overscroll-contain [scrollbar-color:var(--border)_transparent] [scrollbar-width:thin]",
              )}
            >
              {rows.map((source) => (
                <SourceRow
                  key={source.id}
                  source={source}
                  strand={mixed ? parts.find((part) => part.title === source.part) : undefined}
                  handle={handle}
                />
              ))}
            </ul>
          </CollapsibleContent>
        </Collapsible>
      ) : null}
      {trailing !== undefined ? (
        <div className={cn("flex flex-col gap-1", rows.length > 0 && "mt-1.5")}>{trailing}</div>
      ) : null}
    </section>
  );
}

function SourceRow({
  source,
  strand,
  handle,
}: {
  source: Source;
  strand: Part | undefined;
  handle: ReturnType<typeof useSources>;
}) {
  const url = sourceUrl(source);
  const detail = source.gist ?? source.title;
  const canJump = handle !== null && (url === undefined || detail !== undefined);
  const KindIcon = SOURCE_KIND_ICON[source.kind];

  const meta = (
    <span className="mt-1 flex min-w-0 items-center gap-1.5 text-xs leading-[1.45] text-muted-foreground">
      {strand ? (
        <span
          aria-hidden
          className="size-2 shrink-0 rounded-full"
          style={{ backgroundColor: partColor(strand.colorIndex) }}
        />
      ) : null}
      <KindIcon aria-hidden className="size-3.5 shrink-0" />
      <span className="shrink-0">{SOURCE_KIND_LABEL[source.kind]}</span>
      {detail ? (
        <>
          <span aria-hidden className="shrink-0">
            ·
          </span>
          {url ? (
            <a
              className={cn("min-w-0 truncate", hashLinkText)}
              href={url}
              target="_blank"
              rel="noreferrer"
            >
              {source.label}
            </a>
          ) : (
            <span className="min-w-0 truncate">{source.label}</span>
          )}
        </>
      ) : null}
    </span>
  );

  if (canJump && !url) {
    return (
      <li className="py-2">
        <HashLink
          selection={handle.selectionForSource(source)}
          onSelect={() => handle.onOpenSource(source)}
          className="block min-w-0"
          ariaLabel={`Open ${source.label} in the review`}
        >
          <span className={cn(gistText, hashLinkText)}>{detail ?? source.label}</span>
          {meta}
        </HashLink>
      </li>
    );
  }

  let primary: ReactNode;
  if (detail && canJump) {
    primary = (
      <HashLink
        selection={handle.selectionForSource(source)}
        onSelect={() => handle.onOpenSource(source)}
        className={cn(gistText, hashLinkText)}
        ariaLabel={`Open ${source.label} in the review`}
      >
        {detail}
      </HashLink>
    );
  } else if (detail) {
    primary = <span className={gistText}>{detail}</span>;
  } else if (url) {
    primary = (
      <a className={cn(gistText, hashLinkText)} href={url} target="_blank" rel="noreferrer">
        {source.label}
      </a>
    );
  } else {
    primary = <span className={gistText}>{source.label}</span>;
  }

  return (
    <li className="py-2">
      {primary}
      {meta}
    </li>
  );
}
