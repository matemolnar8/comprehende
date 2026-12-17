import { useEffect, useLayoutEffect, useMemo, useState, type ReactNode } from "react";
import type { Theme } from "../../schema/theme.ts";
import { cn } from "@/lib/utils.ts";
import { Badge } from "@/components/ui/badge.tsx";
import { Button } from "@/components/ui/button.tsx";
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from "@/components/ui/collapsible.tsx";
import { Segmented, SegmentedItem } from "@/components/ui/segmented.tsx";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet.tsx";
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@/components/ui/tooltip.tsx";
import { AskAgent } from "../components/AskAgent.tsx";
import { AttentionAlert, AttentionMark, AttentionToggle } from "../components/Attention.tsx";
import { DiffStat } from "../components/DiffStat.tsx";
import { Brief } from "../components/GroupBrief.tsx";
import { HashLink, hashLinkText } from "../components/HashLink.tsx";
import { InlineMd } from "../components/InlineMd.tsx";
import { Kbd } from "../components/Kbd.tsx";
import { BriefField, DisclosureToggle, briefProse } from "../components/Kicker.tsx";
import { Logo } from "../components/Logo.tsx";
import { MovedChip } from "../components/MovedChip.tsx";
import { GroupViewedToggle, ViewedToggle } from "../components/ViewedToggle.tsx";
import { AgentTargetProvider } from "../lib/AgentTargetProvider.tsx";
import { applyCustomTheme } from "../lib/custom-theme.ts";
import { ReviewCommentsProvider } from "../lib/ReviewCommentsProvider.tsx";
import { SourcesProvider } from "../lib/sources-context.tsx";
import { applyResolvedTheme } from "../lib/theme.ts";
import { CATALOGUE_ENTRIES, type CatalogueEntry, type CatalogueEntryId } from "./entries.ts";

type ThemePreset = "light" | "dark" | "custom";
type FrameWidth = 1440 | 900 | 390;

const SAMPLE_CUSTOM_THEME: Theme = {
  radius: "0.5rem",
  light: {
    background: "#faf6ee",
    foreground: "#1c1917",
    card: "#fffdf9",
    "card-foreground": "#1c1917",
    popover: "#fffdf9",
    "popover-foreground": "#1c1917",
    primary: "#0f766e",
    "primary-foreground": "#ffffff",
    secondary: "#efe9dc",
    "secondary-foreground": "#1c1917",
    muted: "#efe9dc",
    "muted-foreground": "#57534e",
    accent: "#e6f2ef",
    "accent-foreground": "#1c1917",
    border: "#dfd6c5",
    input: "#dfd6c5",
    ring: "#0f766e",
  },
};

const FRAME_WIDTHS: readonly FrameWidth[] = [1440, 900, 390];

export function CatalogueApp() {
  const [themePreset, setThemePreset] = useState<ThemePreset>("light");
  const [frameWidth, setFrameWidth] = useState<FrameWidth>(1440);

  useEffect(() => {
    applyResolvedTheme(themePreset === "dark" ? "dark" : "light");
  }, [themePreset]);

  useLayoutEffect(() => {
    if (themePreset !== "custom") {
      return undefined;
    }
    return applyCustomTheme(SAMPLE_CUSTOM_THEME);
  }, [themePreset]);

  const sourcesHandle = useMemo(
    () => ({
      byId: new Map(),
      staleIds: new Set<string>(),
      onCite: () => {},
      onOpenSource: () => {},
      selectionForSource: () => ({ kind: "overview" as const }),
    }),
    [],
  );

  return (
    <TooltipProvider delayDuration={400}>
      <SourcesProvider value={sourcesHandle}>
        <AgentTargetProvider repo={{ name: "comprehende", origin: null, root: null }}>
          <ReviewCommentsProvider baseSha="catalogue-base" headSha="catalogue-head">
            <div className="min-h-full bg-background text-foreground">
              <header className="sticky top-0 z-20 border-b border-border bg-card/95 backdrop-blur">
                <div className="mx-auto flex max-w-[1480px] flex-wrap items-center justify-between gap-3 px-5 py-3">
                  <div className="flex items-center gap-3">
                    <Logo />
                    <span className="text-sm font-semibold">UI Component Catalogue</span>
                    <Badge variant="neutral" size="sm">
                      Dev only · {CATALOGUE_ENTRIES.length} blocks
                    </Badge>
                  </div>
                  <div className="flex flex-wrap items-center gap-3">
                    <Segmented label="Theme preset" size="sm">
                      <SegmentedItem
                        active={themePreset === "light"}
                        onClick={() => setThemePreset("light")}
                      >
                        Light
                      </SegmentedItem>
                      <SegmentedItem
                        active={themePreset === "dark"}
                        onClick={() => setThemePreset("dark")}
                      >
                        Dark
                      </SegmentedItem>
                      <SegmentedItem
                        active={themePreset === "custom"}
                        onClick={() => setThemePreset("custom")}
                      >
                        Custom theme
                      </SegmentedItem>
                    </Segmented>
                    <Segmented label="Container width" size="sm">
                      {FRAME_WIDTHS.map((width) => (
                        <SegmentedItem
                          key={width}
                          active={frameWidth === width}
                          onClick={() => setFrameWidth(width)}
                        >
                          {width}px
                        </SegmentedItem>
                      ))}
                    </Segmented>
                  </div>
                </div>
              </header>

              <main className="mx-auto px-5 py-6">
                <div
                  style={{ maxWidth: `${frameWidth}px` }}
                  className={cn(
                    "mx-auto transition-[max-width] duration-[var(--motion)] ease-[var(--motion-ease)]",
                    frameWidth < 1440 &&
                      "rounded-lg border border-dashed border-border bg-background p-4 shadow-card",
                  )}
                >
                  <div className="mb-6 flex flex-wrap items-baseline justify-between gap-2">
                    <div>
                      <h1 className="m-0 font-display text-title-sm text-foreground">
                        Shared UI primitives
                      </h1>
                      <p className="m-0 mt-1 text-sm text-muted-foreground">
                        Reuse these building blocks before adding new markup. Manifest:{" "}
                        <code>src/ui/catalogue/entries.ts</code>.
                      </p>
                    </div>
                    <span className="font-mono text-xs text-muted-foreground">
                      Container: {frameWidth}px · Theme: {themePreset}
                    </span>
                  </div>

                  <div
                    className={cn("grid grid-cols-1 gap-5", frameWidth >= 1440 && "lg:grid-cols-2")}
                  >
                    {CATALOGUE_ENTRIES.map((entry) => (
                      <EntryCard key={entry.id} entry={entry} narrow={frameWidth < 640}>
                        <EntryPreview id={entry.id} />
                      </EntryCard>
                    ))}
                  </div>
                </div>
              </main>
            </div>
          </ReviewCommentsProvider>
        </AgentTargetProvider>
      </SourcesProvider>
    </TooltipProvider>
  );
}

function EntryCard(props: { entry: CatalogueEntry; narrow: boolean; children: ReactNode }) {
  const { entry, narrow } = props;
  return (
    <section
      aria-labelledby={`cat-${entry.id}`}
      className="flex min-w-0 flex-col rounded-lg border border-border bg-card p-4 shadow-card"
    >
      <header className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <div className="min-w-0">
          <h2 id={`cat-${entry.id}`} className="m-0 text-sm font-semibold text-foreground">
            {entry.name}
          </h2>
          <p className="m-0 mt-0.5 font-mono text-xs text-muted-foreground">{entry.sourcePath}</p>
        </div>
        <Badge variant="outline" size="sm">
          {entry.category}
        </Badge>
      </header>
      <p className="m-0 mb-3 text-[13px] leading-[1.45] text-muted-foreground">
        <InlineMd text={entry.summary} />
      </p>
      <div className="mb-4 rounded-md border border-border bg-background p-3">{props.children}</div>
      <div
        className={cn(
          "mt-auto grid grid-cols-1 gap-3 border-t border-border pt-3 text-xs leading-[1.45]",
          !narrow && "sm:grid-cols-2",
        )}
      >
        <div>
          <p className="m-0 mb-1 font-semibold text-add">When to use</p>
          <ul className="m-0 list-disc space-y-1 pl-4 text-muted-foreground">
            {entry.whenToUse.map((rule) => (
              <li key={rule}>
                <InlineMd text={rule} />
              </li>
            ))}
          </ul>
        </div>
        <div>
          <p className="m-0 mb-1 font-semibold text-del">When NOT to use</p>
          <ul className="m-0 list-disc space-y-1 pl-4 text-muted-foreground">
            {entry.whenNotToUse.map((rule) => (
              <li key={rule}>
                <InlineMd text={rule} />
              </li>
            ))}
          </ul>
        </div>
      </div>
    </section>
  );
}

function EntryPreview(props: { id: CatalogueEntryId }) {
  switch (props.id) {
    case "brief":
      return (
        <Brief
          kicker="01 · Session auth"
          title="Cap retry attempts"
          titleSize="overview"
          kickerExtra={<Badge variant="neutral">kickerExtra</Badge>}
        >
          <BriefField kicker="What">
            <p className={briefProse}>
              Caps retries at three attempts and surfaces timeout errors.
            </p>
          </BriefField>
        </Brief>
      );
    case "disclosure-toggle":
      return <DisclosurePreview />;
    case "attention":
      return <AttentionPreview />;
    case "segmented":
      return <SegmentedPreview />;
    case "ask-agent":
      return (
        <div className="flex flex-wrap items-center gap-3">
          <AskAgent prompt="Explain this review" scope="overview" />
          <AskAgent prompt="Why does retry cap at 3?" scope="question" />
        </div>
      );
    case "badge":
      return (
        <div className="flex flex-wrap items-center gap-2">
          <Badge variant="neutral">3</Badge>
          <Badge variant="new">New</Badge>
          <Badge variant="changed">Changed</Badge>
          <Badge variant="ref">A</Badge>
          <Badge variant="outline">Outline</Badge>
          <Badge variant="secondary">Secondary</Badge>
        </div>
      );
    case "tooltip":
      return (
        <div className="flex items-center gap-3">
          <Tooltip>
            <TooltipTrigger asChild>
              <Button type="button" size="sm" variant="outline">
                Hover for shortcut
              </Button>
            </TooltipTrigger>
            <TooltipContent className="flex items-center gap-2">
              Toggle wrap <Kbd>w</Kbd>
            </TooltipContent>
          </Tooltip>
          <span className="text-xs text-muted-foreground">Floats with border and shadow.</span>
        </div>
      );
    case "sheet":
      return (
        <Sheet>
          <SheetTrigger asChild>
            <Button type="button" size="sm" variant="outline">
              Open sample sheet
            </Button>
          </SheetTrigger>
          <SheetContent>
            <SheetHeader>
              <SheetTitle>Sample workspace sheet</SheetTitle>
              <SheetDescription>
                Secondary review drawer with backdrop overlay, border, and Escape dismissal.
              </SheetDescription>
            </SheetHeader>
          </SheetContent>
        </Sheet>
      );
    case "hash-link":
      return (
        <div className="flex flex-wrap items-center gap-3 text-sm">
          <HashLink
            selection={{ kind: "overview" }}
            onSelect={() => {}}
            className={cn("text-primary", hashLinkText)}
          >
            Back to Overview
          </HashLink>
          <HashLink
            selection={{ kind: "group", id: "retry-cap" }}
            onSelect={() => {}}
            className={cn("text-primary", hashLinkText)}
          >
            01 Retry cap
          </HashLink>
        </div>
      );
    case "diff-stat":
      return (
        <div className="flex flex-wrap items-center gap-4 text-xs text-muted-foreground">
          <span className="inline-flex items-center gap-1.5">
            Code <DiffStat removed={326} added={349} />
          </span>
          <span className="inline-flex items-center gap-1.5">
            Tests <DiffStat removed={0} added={95} />
          </span>
          <span className="inline-flex items-center gap-1.5">
            Removed only <DiffStat removed={18} added={0} />
          </span>
        </div>
      );
    case "moved-chip":
      return (
        <MovedChip label={{ text: "Lines 12–28 moved from", path: "src/legacy/retry.ts:44" }} />
      );
    case "viewed-toggle":
      return <ViewedPreview />;
    default: {
      const exhaustive: never = props.id;
      throw new Error(`Missing catalogue preview for ${String(exhaustive)}`);
    }
  }
}

function DisclosurePreview() {
  const [open, setOpen] = useState(false);
  return (
    <Collapsible open={open} onOpenChange={setOpen}>
      <DisclosureToggle
        label="Sources"
        count={3}
        className="text-xs font-semibold text-foreground/70"
      />
      <CollapsibleContent>
        <p className="m-0 mt-2 text-xs text-muted-foreground">
          Expanded disclosure content stays inline without moving the reader.
        </p>
      </CollapsibleContent>
    </Collapsible>
  );
}

function AttentionPreview() {
  const [open, setOpen] = useState(false);
  return (
    <div className="flex flex-col gap-3">
      <Collapsible open={open} onOpenChange={setOpen}>
        <div className="flex flex-wrap items-center gap-3">
          <AttentionMark kind="risk" />
          <CollapsibleTrigger asChild>
            <AttentionToggle kind="contract" open={open} />
          </CollapsibleTrigger>
        </div>
        <CollapsibleContent>
          <p className="m-0 mt-3 rounded-md border border-warn/30 bg-warn/[0.06] px-3 py-2 text-xs text-foreground">
            Inline Overview preview of the contract call.
          </p>
        </CollapsibleContent>
      </Collapsible>
      <AttentionAlert
        groupId="catalogue-demo"
        groupLabel="01 Demo"
        attention={{
          kind: "tradeoff",
          note: "Retrying inline keeps callers simple, at the cost of holding worker slots during outages.",
        }}
      />
    </div>
  );
}

function SegmentedPreview() {
  const [mode, setMode] = useState<"unified" | "split">("unified");
  return (
    <Segmented label="Diff layout">
      <SegmentedItem active={mode === "unified"} onClick={() => setMode("unified")}>
        Unified
      </SegmentedItem>
      <SegmentedItem active={mode === "split"} onClick={() => setMode("split")}>
        Split
      </SegmentedItem>
    </Segmented>
  );
}

function ViewedPreview() {
  const [fileViewed, setFileViewed] = useState(false);
  const [groupViewed, setGroupViewed] = useState<Set<string>>(() => new Set(["src/a.ts"]));
  const paths = ["src/a.ts", "src/b.ts"];
  return (
    <div className="flex flex-wrap items-center gap-4">
      <ViewedToggle viewed={fileViewed} onChange={setFileViewed} />
      <GroupViewedToggle
        paths={paths}
        viewedPaths={groupViewed}
        groupTitle="Mechanical renames"
        onChange={(targets, next) => setGroupViewed(next ? new Set(targets) : new Set())}
      />
      <GroupViewedToggle
        paths={paths}
        viewedPaths={groupViewed}
        groupTitle="Mechanical renames"
        compact
        onChange={(targets, next) => setGroupViewed(next ? new Set(targets) : new Set())}
      />
    </div>
  );
}
