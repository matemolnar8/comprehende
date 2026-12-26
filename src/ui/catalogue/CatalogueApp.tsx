import { useEffect, useLayoutEffect, useMemo, useState, type ReactNode } from "react";
import type { Theme } from "../../schema/theme.ts";
import { Badge } from "@/components/ui/badge.tsx";
import { Button } from "@/components/ui/button.tsx";
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from "@/components/ui/collapsible.tsx";
import { Kbd } from "@/components/ui/kbd.tsx";
import { Segmented, SegmentedItem } from "@/components/ui/segmented.tsx";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet.tsx";
import { Tip, TooltipProvider } from "@/components/ui/tooltip.tsx";
import { cn } from "@/lib/utils.ts";
import { AskAgent } from "../components/AskAgent.tsx";
import { AttentionAlert, AttentionMark, AttentionToggle } from "../components/Attention.tsx";
import { DiffStat } from "../components/DiffStat.tsx";
import { Brief, BriefField } from "../components/GroupBrief.tsx";
import { HashLink, hashLinkText } from "../components/HashLink.tsx";
import { InlineMd } from "../components/InlineMd.tsx";
import { briefProse, DisclosureToggle } from "../components/Kicker.tsx";
import { Logo } from "../components/Logo.tsx";
import { MovedChip } from "../components/MovedChip.tsx";
import { GroupViewedToggle, ViewedToggle } from "../components/ViewedToggle.tsx";
import { AgentTargetProvider } from "../lib/agent-targets.ts";
import { ReviewCommentsProvider } from "../lib/review-comments.ts";
import { SourcesProvider } from "../lib/sources-context.tsx";
import { applyCustomTheme, applyResolvedTheme } from "../lib/theme.ts";
import { CATALOGUE_ENTRIES, type CatalogueEntryId } from "./entries.ts";

type ThemePreset = "light" | "dark" | "custom";
const THEME_PRESETS: readonly { id: ThemePreset; label: string }[] = [
  { id: "light", label: "Light" },
  { id: "dark", label: "Dark" },
  { id: "custom", label: "Custom theme" },
];
const BADGE_SAMPLES = [
  { variant: "neutral", label: "3" },
  { variant: "new", label: "New" },
  { variant: "changed", label: "Changed" },
  { variant: "ref", label: "A" },
  { variant: "outline", label: "Outline" },
  { variant: "secondary", label: "Secondary" },
] as const;
const WIDTHS = [1440, 900, 390] as const;
const CUSTOM_THEME: Theme = {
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

export function CatalogueApp() {
  const [preset, setPreset] = useState<ThemePreset>("light");
  const [width, setWidth] = useState<(typeof WIDTHS)[number]>(1440);
  useEffect(() => applyResolvedTheme(preset === "dark" ? "dark" : "light"), [preset]);
  useLayoutEffect(
    () => (preset === "custom" ? applyCustomTheme(CUSTOM_THEME) : undefined),
    [preset],
  );
  const sources = useMemo(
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
      <SourcesProvider value={sources}>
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
                      {THEME_PRESETS.map((option) => (
                        <SegmentedItem
                          key={option.id}
                          active={preset === option.id}
                          onClick={() => setPreset(option.id)}
                        >
                          {option.label}
                        </SegmentedItem>
                      ))}
                    </Segmented>
                    <Segmented label="Container width" size="sm">
                      {WIDTHS.map((containerWidth) => (
                        <SegmentedItem
                          key={containerWidth}
                          active={width === containerWidth}
                          onClick={() => setWidth(containerWidth)}
                        >
                          {containerWidth}px
                        </SegmentedItem>
                      ))}
                    </Segmented>
                  </div>
                </div>
              </header>
              <main className="mx-auto px-5 py-6">
                <div
                  style={{ maxWidth: `${width}px` }}
                  className={cn(
                    "mx-auto transition-[max-width] duration-[var(--motion)] ease-[var(--motion-ease)]",
                    width < 1440 &&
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
                      Container: {width}px · Theme: {preset}
                    </span>
                  </div>
                  <div className={cn("grid grid-cols-1 gap-5", width >= 1440 && "lg:grid-cols-2")}>
                    {CATALOGUE_ENTRIES.map((entry) => (
                      <section
                        key={entry.id}
                        aria-labelledby={`cat-${entry.id}`}
                        className="flex min-w-0 flex-col rounded-lg border border-border bg-card p-4 shadow-card"
                      >
                        <header className="mb-3 flex flex-wrap items-center justify-between gap-2">
                          <div className="min-w-0">
                            <h2
                              id={`cat-${entry.id}`}
                              className="m-0 text-sm font-semibold text-foreground"
                            >
                              {entry.name}
                            </h2>
                            <p className="m-0 mt-0.5 font-mono text-xs text-muted-foreground">
                              {entry.sourcePath}
                            </p>
                          </div>
                          <Badge variant="outline" size="sm">
                            {entry.category}
                          </Badge>
                        </header>
                        <p className="m-0 mb-3 text-[13px] leading-[1.45] text-muted-foreground">
                          <InlineMd text={entry.summary} />
                        </p>
                        <div className="mb-4 rounded-md border border-border bg-background p-3">
                          <EntryPreview id={entry.id} />
                        </div>
                        <div
                          className={cn(
                            "mt-auto grid grid-cols-1 gap-3 border-t border-border pt-3 text-xs leading-[1.45]",
                            width >= 640 && "sm:grid-cols-2",
                          )}
                        >
                          {(
                            [
                              ["When to use", "text-add", entry.whenToUse],
                              ["When NOT to use", "text-del", entry.whenNotToUse],
                            ] as const
                          ).map(([label, tone, items]) => (
                            <div key={label}>
                              <p className={cn("m-0 mb-1 font-semibold", tone)}>{label}</p>
                              <ul className="m-0 list-disc space-y-1 pl-4 text-muted-foreground">
                                {items.map((rule) => (
                                  <li key={rule}>
                                    <InlineMd text={rule} />
                                  </li>
                                ))}
                              </ul>
                            </div>
                          ))}
                        </div>
                      </section>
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

function EntryPreview({ id }: { id: CatalogueEntryId }) {
  const [open, setOpen] = useState(false);
  const [mode, setMode] = useState<"unified" | "split">("unified");
  const [fileViewed, setFileViewed] = useState(false);
  const [groupViewed, setGroupViewed] = useState<Set<string>>(() => new Set(["src/a.ts"]));
  const paths = ["src/a.ts", "src/b.ts"];
  const map: Record<CatalogueEntryId, ReactNode> = {
    brief: (
      <Brief
        kicker="01 · Session auth"
        title="Cap retry attempts"
        titleSize="overview"
        kickerExtra={<Badge variant="neutral">kickerExtra</Badge>}
      >
        <BriefField kicker="What">
          <p className={briefProse}>Caps retries at three attempts and surfaces timeout errors.</p>
        </BriefField>
      </Brief>
    ),
    "disclosure-toggle": (
      <Collapsible open={open} onOpenChange={setOpen}>
        <DisclosureToggle
          label="Sources"
          count={3}
          className="text-xs font-semibold text-foreground/70"
        />
        <CollapsibleContent>
          <p className="m-0 mt-2 text-xs text-muted-foreground">
            Expanded disclosure content stays inline.
          </p>
        </CollapsibleContent>
      </Collapsible>
    ),
    attention: (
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
    ),
    segmented: (
      <Segmented label="Diff layout">
        <SegmentedItem active={mode === "unified"} onClick={() => setMode("unified")}>
          Unified
        </SegmentedItem>
        <SegmentedItem active={mode === "split"} onClick={() => setMode("split")}>
          Split
        </SegmentedItem>
      </Segmented>
    ),
    "ask-agent": (
      <div className="flex flex-wrap items-center gap-3">
        <AskAgent prompt="Explain this review" scope="overview" />
        <AskAgent prompt="Why does retry cap at 3?" scope="question" />
      </div>
    ),
    badge: (
      <div className="flex flex-wrap items-center gap-2">
        {BADGE_SAMPLES.map((sample) => (
          <Badge key={sample.variant} variant={sample.variant}>
            {sample.label}
          </Badge>
        ))}
      </div>
    ),
    tooltip: (
      <div className="flex items-center gap-3">
        <Tip
          label={
            <>
              Toggle wrap <Kbd>w</Kbd>
            </>
          }
          className="flex items-center gap-2"
        >
          <Button type="button" size="sm" variant="outline">
            Hover for shortcut
          </Button>
        </Tip>
        <span className="text-xs text-muted-foreground">Floats with border and shadow.</span>
      </div>
    ),
    sheet: (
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
    ),
    "hash-link": (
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
    ),
    "diff-stat": (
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
    ),
    "moved-chip": (
      <MovedChip label={{ text: "Lines 12–28 moved from", path: "src/legacy/retry.ts:44" }} />
    ),
    "viewed-toggle": (
      <div className="flex flex-wrap items-center gap-4">
        <ViewedToggle viewed={fileViewed} onChange={setFileViewed} />
        <GroupViewedToggle
          files={paths.map((path) => ({ path, keys: [path] }))}
          viewedKeys={groupViewed}
          groupTitle="Mechanical renames"
          onChange={(targets, next) => setGroupViewed(next ? new Set(targets) : new Set())}
        />
        <GroupViewedToggle
          files={paths.map((path) => ({ path, keys: [path] }))}
          viewedKeys={groupViewed}
          groupTitle="Mechanical renames"
          compact
          onChange={(targets, next) => setGroupViewed(next ? new Set(targets) : new Set())}
        />
      </div>
    ),
  };
  return map[id];
}
