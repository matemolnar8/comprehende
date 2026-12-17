import {
  useCallback,
  useEffect,
  useEffectEvent,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { useDefaultLayout, usePanelRef } from "react-resizable-panels";
import { fetchHunks, fetchReview, type ApiGroupFile, type ReviewMeta } from "./api.ts";
import { REVIEW_BUCKETS } from "../api/types.ts";
import { Header } from "./components/Header.tsx";
import { Logo } from "./components/Logo.tsx";
import { type InspectorState } from "./components/Inspector.tsx";
import { MobileShell } from "./components/MobileShell.tsx";
import { ReviewStage } from "./components/ReviewStage.tsx";
import { Sidebar } from "./components/Sidebar.tsx";
import { WaitMark } from "./components/WaitMark.tsx";
import { waitCopy } from "./lib/wait.ts";
import { applyCustomTheme, pickThemeChoice } from "./lib/custom-theme.ts";
import { useTheme } from "./lib/ThemeProvider.tsx";
import { fileIndexAtHunk, filesFromPayload } from "./lib/group-files.ts";
import { toggleMarkdownView } from "./lib/markdown-view.ts";
import { visibleFileComments } from "./lib/source-display.ts";
import { runViewTransition, selectionMotion } from "./lib/motion.ts";
import {
  hashWriteMode,
  pageTitle,
  sameSelection,
  selectionFromHash,
  serializeHash,
  shiftPartSelection,
  shiftSelection,
  urlWithSelection,
  type Selection,
} from "./lib/selection.ts";
import { colorIndexByGroupId, groupParts, isMixedReview, partColor } from "./lib/parts.ts";
import { attentionKey, openTargetForSource, reviewClaims } from "./lib/claims.ts";
import { SourcesProvider } from "./lib/sources-context.tsx";
import { AgentTargetProvider } from "./lib/AgentTargetProvider.tsx";
import { ReviewCommentsProvider } from "./lib/ReviewCommentsProvider.tsx";
import { useViewedFiles } from "./lib/use-viewed-files.ts";
import { resolveWrap, useNarrow } from "./lib/narrow.ts";
import { linePinnedSources } from "../schema/source.ts";
import type { Source } from "../schema/types.ts";
import {
  ResizableHandle,
  ResizablePanel,
  ResizablePanelGroup,
} from "@/components/ui/resizable.tsx";
import { TooltipProvider } from "@/components/ui/tooltip.tsx";
import { cn } from "@/lib/utils.ts";

export function App() {
  const [meta, setMeta] = useState<ReviewMeta | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [selection, setSelection] = useState<Selection | null>(null);
  const [payloadFiles, setPayloadFiles] = useState<ApiGroupFile[]>([]);
  const [hunksKey, setHunksKey] = useState<string | null>(null);
  const [hunkError, setHunkError] = useState<string | null>(null);
  const [wrapOverride, setWrapOverride] = useState<boolean | null>(null);
  const [split, setSplit] = useState(false);
  const [splitRatio, setSplitRatio] = useState(0.5);
  const [showComments, setShowComments] = useState(true);
  const [focusCommentId, setFocusCommentId] = useState<string | null>(null);
  const [focusClaimKey, setFocusClaimKey] = useState<string | null>(null);
  const [activeHunk, setActiveHunk] = useState(0);
  const [inspector, setInspector] = useState<InspectorState | null>(null);
  const [loading, setLoading] = useState(true);
  const mainRef = useRef<HTMLElement>(null);
  const hashReady = useRef(false);
  const appliedHash = useRef<string | null>(null);
  const narrow = useNarrow();
  const wrap = resolveWrap(wrapOverride);
  const toggleWrap = useCallback(() => setWrapOverride(!wrap), [wrap]);
  const { defaultLayout, onLayoutChanged } = useDefaultLayout({
    id: "comprehende-shell-overlay",
    panelIds: ["stack", "main"],
    onlySaveAfterUserInteractions: true,
  });
  const sidebarRef = usePanelRef();
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const toggleSidebar = useCallback(() => {
    const panel = sidebarRef.current;
    if (panel?.isCollapsed() === true) {
      panel.expand();
    } else {
      panel?.collapse();
    }
  }, [sidebarRef]);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const next = await fetchReview();
      setMeta(next);
      setSelection((current) => current ?? selectionFromHash(next, window.location.hash));
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : String(cause));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const { themeChoice } = useTheme();
  const themes = meta?.themes ?? [];
  const theme = themes.find((item) => item.source === pickThemeChoice(themes, themeChoice))?.theme;
  useLayoutEffect(() => (theme === undefined ? undefined : applyCustomTheme(theme)), [theme]);

  useEffect(() => {
    if (meta === null || selection === null) {
      return;
    }
    const mode = hashWriteMode(meta, window.location.hash, selection, hashReady.current);
    appliedHash.current = serializeHash(selection);
    hashReady.current = true;
    if (mode === "skip") {
      return;
    }
    const url = urlWithSelection(window.location.href, selection);
    if (mode === "replace") {
      history.replaceState(null, "", url);
      return;
    }
    history.pushState(null, "", url);
  }, [meta, selection]);

  useEffect(() => {
    if (meta !== null) {
      document.title = pageTitle(meta, selection);
    }
  }, [meta, selection]);

  const selectedKey =
    selection?.kind === "group"
      ? selection.id
      : selection?.kind === REVIEW_BUCKETS.unassigned
        ? REVIEW_BUCKETS.unassigned
        : selection?.kind === REVIEW_BUCKETS.lockfiles
          ? REVIEW_BUCKETS.lockfiles
          : null;

  useEffect(() => {
    if (selectedKey === null) {
      setPayloadFiles([]);
      setHunksKey(null);
      return;
    }
    let cancelled = false;
    setHunkError(null);
    void fetchHunks(selectedKey)
      .then((payload) => {
        if (!cancelled) {
          setPayloadFiles(payload.files);
          setHunksKey(selectedKey);
          setActiveHunk(0);
        }
      })
      .catch((cause: unknown) => {
        if (!cancelled) {
          setPayloadFiles([]);
          setHunksKey(selectedKey);
          setHunkError(cause instanceof Error ? cause.message : String(cause));
        }
      });
    return () => {
      cancelled = true;
    };
  }, [selectedKey]);

  const hunksLoading = selectedKey !== null && selectedKey !== hunksKey;

  const selectWithMotion = useCallback(
    (next: Selection) => {
      if (sameSelection(next, selection) && inspector === null) {
        return;
      }
      runViewTransition(
        () => {
          setSelection(next);
          setInspector(null);
        },
        selectionMotion({ inspectorOpen: inspector !== null, narrow }),
      );
    },
    [inspector, narrow, selection],
  );

  const selectFromNav = useCallback(
    (next: Selection) => {
      setFocusClaimKey(null);
      selectWithMotion(next);
    },
    [selectWithMotion],
  );

  useEffect(() => {
    const applyHash = () => {
      if (meta === null) {
        return;
      }
      const restored = selectionFromHash(meta, window.location.hash);
      const canonical = serializeHash(restored);
      if (appliedHash.current === canonical) {
        return;
      }
      appliedHash.current = canonical;
      selectFromNav(restored);
    };
    window.addEventListener("hashchange", applyHash);
    window.addEventListener("popstate", applyHash);
    return () => {
      window.removeEventListener("hashchange", applyHash);
      window.removeEventListener("popstate", applyHash);
    };
  }, [meta, selectFromNav]);

  const openInspector = useCallback((path: string) => {
    runViewTransition(() => {
      setInspector({ path, mode: "file", side: "new" });
    }, "scene");
  }, []);

  const closeInspector = useCallback(() => {
    if (inspector === null) {
      return;
    }
    runViewTransition(() => setInspector(null), "scene");
  }, [inspector]);

  const { viewedPaths, setFileViewed, setFilesViewed } = useViewedFiles(
    meta?.resolved.baseSha,
    meta?.resolved.headSha,
  );

  const openAttention = useCallback(
    (groupId: string) => {
      setFocusClaimKey(attentionKey(groupId));
      setFocusCommentId(null);
      selectWithMotion({ kind: "group", id: groupId });
    },
    [selectWithMotion],
  );

  const scrollToHunk = useCallback((index: number) => {
    setActiveHunk(index);
    requestAnimationFrame(() => {
      requestAnimationFrame(() => {
        const main = mainRef.current;
        const target = (main ?? document).querySelector(
          `[data-hunk="${index}"]`,
        ) as HTMLElement | null;
        if (target === null || main === null) {
          target?.scrollIntoView({ block: "start", behavior: "instant" });
          return;
        }
        // scroll the file header to the top of the main viewport (below its padding)
        const mainRect = main.getBoundingClientRect();
        const targetRect = target.getBoundingClientRect();
        const top = targetRect.top - mainRect.top + main.scrollTop - 8;
        main.scrollTo({ top, behavior: "instant" });
      });
    });
  }, []);

  const moveSelection = (step: -1 | 1) => () =>
    shiftSelection(meta, selection, selectFromNav, step);
  const movePart = (step: -1 | 1) => () => shiftPartSelection(meta, selection, selectFromNav, step);
  const whenNoInspector = (run: () => void) => () => {
    if (inspector === null) {
      run();
    }
  };
  const shortcuts: Partial<Record<string, Shortcut>> = {
    w: toggleWrap,
    b: () => {
      if (!narrow) {
        toggleSidebar();
      }
    },
    c: () => {
      if (linePinnedSources(meta?.document.sources).length > 0) {
        setShowComments((value) => !value);
      }
    },
    r: () => void load(),
    o: () => selectFromNav({ kind: "overview" }),
    h: () => {
      if (meta?.changes !== undefined) {
        selectFromNav({ kind: "changes" });
      }
    },
    u: () => selectFromNav({ kind: REVIEW_BUCKETS.unassigned }),
    Escape: closeInspector,
    "[": { move: moveSelection(-1) },
    "]": { move: moveSelection(1) },
    "{": { move: movePart(-1) },
    "}": { move: movePart(1) },
    m: toggleMarkdownView,
    s: whenNoInspector(() =>
      setSplit((value) => {
        if (!value) {
          setSplitRatio(0.5);
        }
        return !value;
      }),
    ),
    j: whenNoInspector(() => {
      const files = filesFromPayload(payloadFiles);
      const current = fileIndexAtHunk(files, activeHunk);
      const next = files[Math.min(files.length - 1, Math.max(current, 0) + 1)];
      if (next !== undefined) {
        scrollToHunk(next.firstIndex);
      }
    }),
    k: whenNoInspector(() => {
      const files = filesFromPayload(payloadFiles);
      const current = fileIndexAtHunk(files, activeHunk);
      const previous = files[Math.max(0, (current === -1 ? 0 : current) - 1)];
      if (previous !== undefined) {
        scrollToHunk(previous.firstIndex);
      }
    }),
    v: whenNoInspector(() => {
      const files = filesFromPayload(payloadFiles);
      const current = files[Math.max(0, fileIndexAtHunk(files, activeHunk))];
      if (current !== undefined) {
        setFileViewed(current.path, !viewedPaths.has(current.path));
      }
    }),
  };

  const onKey = useEffectEvent((event: KeyboardEvent) => {
    if (event.metaKey || event.ctrlKey || event.altKey) {
      return;
    }
    const target = event.target;
    if (
      target instanceof HTMLElement &&
      (target.isContentEditable || target.closest("input, textarea, select") !== null)
    ) {
      return;
    }
    const shortcut = shortcuts[shortcutKey(event)];
    if (typeof shortcut === "function") {
      shortcut();
    } else if (shortcut !== undefined && !event.repeat) {
      event.preventDefault();
      shortcut.move();
    }
  });

  useEffect(() => {
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  useEffect(() => {
    if (focusClaimKey !== null) {
      return;
    }
    mainRef.current?.scrollTo({ top: 0 });
  }, [focusClaimKey, selection]);

  const selectedGroup = useMemo(() => {
    if (meta === null || selection?.kind !== "group") {
      return null;
    }
    return meta.groups.find((group) => group.id === selection.id) ?? null;
  }, [meta, selection]);

  const groupFiles = useMemo(() => filesFromPayload(payloadFiles), [payloadFiles]);
  const parts = useMemo(() => groupParts(meta?.groups ?? []), [meta]);
  const colorById = useMemo(() => colorIndexByGroupId(parts), [parts]);
  const mixed = isMixedReview(parts);
  const strandColor = mixed && selectedGroup !== null ? colorById.get(selectedGroup.id) : undefined;
  const staleSourceIds = useMemo(
    () => new Set((meta?.staleSources ?? []).map((pin) => pin.id)),
    [meta],
  );
  const pinnedComments = useMemo(() => linePinnedSources(meta?.document.sources), [meta]);
  const visibleComments = useMemo(
    () => visibleFileComments(pinnedComments, showComments, staleSourceIds),
    [pinnedComments, showComments, staleSourceIds],
  );
  const claims = useMemo(
    () => (meta === null ? [] : reviewClaims(meta.document, meta.groups)),
    [meta],
  );
  const renames = useMemo(
    () =>
      new Map(
        (meta?.files ?? []).flatMap((file) =>
          file.oldPath === undefined || file.relocation?.kind === "copy"
            ? []
            : [[file.oldPath, file.path] as const],
        ),
      ),
    [meta],
  );
  const targetForSource = useCallback(
    (source: Source) => {
      if (meta === null) {
        return undefined;
      }
      const currentGroupId = selection?.kind === "group" ? selection.id : undefined;
      return openTargetForSource(source, claims, meta.document, currentGroupId, renames);
    },
    [claims, meta, renames, selection],
  );
  const openSource = useCallback(
    (source: Source) => {
      const target = targetForSource(source);
      if (target === undefined) {
        return;
      }
      setFocusClaimKey(target.claimKey ?? null);
      if (target.commentId !== undefined) {
        setShowComments(true);
        setFocusCommentId(target.commentId);
      } else {
        setFocusCommentId(null);
      }
      selectWithMotion(target.selection);
    },
    [selectWithMotion, targetForSource],
  );
  const sourcesHandle = useMemo(() => {
    const byId = new Map((meta?.document.sources ?? []).map((source) => [source.id, source]));
    return {
      byId,
      staleIds: staleSourceIds,
      onCite: openSource,
      onOpenSource: openSource,
      selectionForSource: (source: Source) =>
        targetForSource(source)?.selection ?? { kind: "overview" as const },
    };
  }, [meta, openSource, staleSourceIds, targetForSource]);

  if (loading && meta === null) {
    return (
      <Boot>
        <p className="mb-5">
          <Logo />
        </p>
        <WaitMark layout="page" label={waitCopy.review} />
      </Boot>
    );
  }
  if (error !== null && meta === null) {
    return <Boot className="text-warn">{error}</Boot>;
  }
  if (meta === null) {
    return null;
  }

  const effectiveSplit = split && !narrow;
  const stage = (
    <ReviewStage
      inspector={inspector}
      wrap={wrap}
      setInspector={setInspector}
      onCloseInspector={closeInspector}
      mainRef={mainRef}
      hunksLoading={hunksLoading}
      compact={narrow}
      selection={selection}
      meta={meta}
      parts={parts}
      selectedGroup={selectedGroup}
      strandColor={strandColor !== undefined ? partColor(strandColor) : undefined}
      hunkError={hunkError}
      files={groupFiles}
      activeHunk={activeHunk}
      split={effectiveSplit}
      splitRatio={splitRatio}
      viewedPaths={viewedPaths}
      onScrollToHunk={scrollToHunk}
      onSelect={selectFromNav}
      onOpenAttention={openAttention}
      onOpenFile={openInspector}
      onSplitRatio={setSplitRatio}
      onViewed={setFileViewed}
      onSetGroupViewed={setFilesViewed}
      comments={visibleComments}
      focusCommentId={focusCommentId ?? undefined}
      focusClaimKey={focusClaimKey ?? undefined}
    />
  );

  return (
    <TooltipProvider delayDuration={400}>
      <SourcesProvider value={sourcesHandle}>
        <AgentTargetProvider repo={meta.repo}>
          <ReviewCommentsProvider baseSha={meta.resolved.baseSha} headSha={meta.resolved.headSha}>
            <div className="flex h-full min-h-0 flex-col" aria-busy={loading || hunksLoading}>
              {narrow ? (
                <MobileShell
                  meta={meta}
                  selection={selection}
                  parts={parts}
                  onSelect={selectFromNav}
                  viewedPaths={viewedPaths}
                  wrap={wrap}
                  onWrap={toggleWrap}
                  onRefresh={() => void load()}
                  comments={showComments}
                  onComments={
                    pinnedComments.length > 0 ? () => setShowComments((value) => !value) : undefined
                  }
                >
                  {stage}
                </MobileShell>
              ) : (
                <>
                  <Header
                    meta={meta}
                    selection={selection}
                    onSelect={selectFromNav}
                    wrap={wrap}
                    split={split}
                    inspectorOpen={inspector !== null}
                    sidebarOpen={sidebarOpen}
                    onSidebar={toggleSidebar}
                    onWrap={toggleWrap}
                    onUnified={() => setSplit(false)}
                    onSplit={() => {
                      setSplit(true);
                      if (!split) {
                        setSplitRatio(0.5);
                      }
                    }}
                    onRefresh={() => void load()}
                    viewedPaths={viewedPaths}
                    busy={loading}
                    comments={showComments}
                    onComments={
                      pinnedComments.length > 0
                        ? () => setShowComments((value) => !value)
                        : undefined
                    }
                  />

                  <ResizablePanelGroup
                    className="min-h-0 flex-1"
                    defaultLayout={defaultLayout}
                    onLayoutChanged={onLayoutChanged}
                  >
                    <ResizablePanel
                      id="stack"
                      defaultSize="20"
                      minSize="14%"
                      collapsible
                      panelRef={sidebarRef}
                      onResize={(size) => setSidebarOpen(size.asPercentage > 0)}
                      className="min-h-0 min-w-0"
                    >
                      <Sidebar
                        meta={meta}
                        selection={selection}
                        parts={parts}
                        viewedPaths={viewedPaths}
                        onSelect={selectFromNav}
                      />
                    </ResizablePanel>
                    <ResizableHandle withHandle />
                    <ResizablePanel
                      id="main"
                      defaultSize="80"
                      minSize="40%"
                      className="min-h-0 min-w-0"
                    >
                      <div className="h-full min-h-0 [[data-motion=scene]_&]:[view-transition-name:review-scene]">
                        {stage}
                      </div>
                    </ResizablePanel>
                  </ResizablePanelGroup>
                </>
              )}
            </div>
          </ReviewCommentsProvider>
        </AgentTargetProvider>
      </SourcesProvider>
    </TooltipProvider>
  );
}

function Boot(props: { children: ReactNode; className?: string }) {
  return (
    <div className={cn("px-10 py-8 text-muted-foreground", props.className)}>{props.children}</div>
  );
}

/** A `move` steps once per press, not on key repeat, and keeps the key from scrolling the page. */
type Shortcut = (() => void) | { move: () => void };

/** Caps Lock turns `w` into `W`, so letters match in either case. Shift still makes a new key: `{` is not `[`, `W` is not `w`. */
function shortcutKey(event: KeyboardEvent): string {
  return event.key.length === 1 && !event.shiftKey ? event.key.toLowerCase() : event.key;
}
