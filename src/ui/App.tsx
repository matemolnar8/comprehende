import {
  useCallback,
  useEffect,
  useEffectEvent,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { useDefaultLayout, usePanelRef } from "react-resizable-panels";
import { REVIEW_BUCKETS } from "../api/types.ts";
import { linePinnedSources } from "../schema/source.ts";
import type { Source } from "../schema/types.ts";
import { fetchHunks, fetchReview, type ApiGroupFile, type ReviewMeta } from "./api.ts";
import {
  ResizableHandle,
  ResizablePanel,
  ResizablePanelGroup,
} from "@/components/ui/resizable.tsx";
import { TooltipProvider } from "@/components/ui/tooltip.tsx";
import { AgentTargetProvider } from "./lib/agent-targets.ts";
import { attentionKey, openTargetForSource, reviewClaims } from "./lib/claims.ts";
import { fileIndexAtHunk, filesFromPayload } from "./lib/group-files.ts";
import { invalidateImages } from "./lib/image-loader.ts";
import { runViewTransition, selectionMotion } from "./lib/motion.ts";
import { resolveWrap, useNarrow } from "./lib/narrow.ts";
import { colorIndexByGroupId, groupParts, isMixedReview, partColor } from "./lib/parts.ts";
import { ReviewCommentsProvider } from "./lib/review-comments.ts";
import { ReviewProvider, type InspectorState, type ReviewCtx } from "./lib/review-ctx.tsx";
import {
  hashWriteMode,
  pageTitle,
  restoreSelection,
  sameSelection,
  selectionFromHash,
  serializeHash,
  shiftPartSelection,
  shiftSelection,
  urlWithSelection,
  type Selection,
} from "./lib/selection.ts";
import { visibleFileComments } from "./lib/source-display.ts";
import { SourcesProvider } from "./lib/sources-context.tsx";
import {
  applyCustomTheme,
  pickThemeChoice,
  toggleMarkdownView,
  useSyncMonoFontEffect,
  useSyncThemeEffect,
  useTheme,
} from "./lib/theme.ts";
import { areKeysViewed, fileViewedKeys, useViewedHunks } from "./lib/viewed-files.ts";
import { waitCopy } from "./lib/wait.ts";
import { Header } from "./components/Header.tsx";
import { Logo } from "./components/Logo.tsx";
import { MobileShell } from "./components/MobileShell.tsx";
import { ReviewStage } from "./components/ReviewStage.tsx";
import { Sidebar } from "./components/Sidebar.tsx";
import { WaitMark } from "./components/WaitMark.tsx";

/** A `move` steps once per press, not on key repeat, and keeps the key from scrolling the page. */
type Shortcut = (() => void) | { move: () => void };

/** Caps Lock turns `w` into `W`, so letters match in either case. Shift still makes a new key: `{` is not `[`, `W` is not `w`. */
function shortcutKey(event: KeyboardEvent): string {
  return event.key.length === 1 && !event.shiftKey ? event.key.toLowerCase() : event.key;
}

export function App() {
  const [meta, setMeta] = useState<ReviewMeta | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [selection, setSelection] = useState<Selection | null>(null);
  const [payloadFiles, setPayloadFiles] = useState<ApiGroupFile[]>([]);
  const [hunksKey, setHunksKey] = useState<string | null>(null);
  const [refreshId, setRefreshId] = useState(0);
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
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const mainRef = useRef<HTMLElement>(null);
  const loadSeqRef = useRef(0);
  const hunksSeqRef = useRef(0);
  const selectionRef = useRef<Selection | null>(null);
  selectionRef.current = selection;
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
  const toggleSidebar = useCallback(() => {
    const panel = sidebarRef.current;
    if (panel?.isCollapsed()) panel.expand();
    else panel?.collapse();
  }, [sidebarRef]);

  const load = useCallback(async () => {
    const seq = ++loadSeqRef.current;
    setLoading(true);
    setError(null);
    try {
      const next = await fetchReview();
      if (seq !== loadSeqRef.current) return;
      const currentSelection = selectionRef.current;
      const nextSelection =
        currentSelection === null
          ? selectionFromHash(next, window.location.hash)
          : restoreSelection(next, currentSelection);
      const nextKey = selectionHunkKey(nextSelection);
      // On a same-group refresh, fetch hunks before committing so the open group stays mounted
      // (preserving scroll and unsaved drafts) and new meta lands with its hunks.
      if (
        currentSelection !== null &&
        nextKey !== null &&
        nextKey === selectionHunkKey(currentSelection)
      ) {
        const hunkSeq = ++hunksSeqRef.current;
        let payload;
        try {
          payload = await fetchHunks(nextKey);
        } catch (cause) {
          if (
            seq === loadSeqRef.current &&
            hunkSeq === hunksSeqRef.current &&
            selectionHunkKey(selectionRef.current) === nextKey
          ) {
            setHunkError(cause instanceof Error ? cause.message : String(cause));
          }
          return;
        }
        if (seq !== loadSeqRef.current) return;
        if (hunkSeq === hunksSeqRef.current && selectionHunkKey(selectionRef.current) === nextKey) {
          setPayloadFiles(payload.files);
          setHunkError(null);
          setHunksKey(nextKey);
        }
      }
      setMeta(next);
      setSelection((current) =>
        current === null
          ? selectionFromHash(next, window.location.hash)
          : restoreSelection(next, current),
      );
      setRefreshId((current) => current + 1);
    } catch (cause) {
      if (seq !== loadSeqRef.current) return;
      setError(cause instanceof Error ? cause.message : String(cause));
    } finally {
      if (seq === loadSeqRef.current) setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  useSyncThemeEffect();
  useSyncMonoFontEffect();
  const { themeChoice } = useTheme();
  const themes = meta?.themes ?? [];
  const theme = themes.find((item) => item.source === pickThemeChoice(themes, themeChoice))?.theme;
  useLayoutEffect(() => (theme === undefined ? undefined : applyCustomTheme(theme)), [theme]);

  // Keep the URL hash in sync without pushing duplicate history entries for initial or stale hashes.
  useEffect(() => {
    if (meta === null || selection === null) return;
    const mode = hashWriteMode(meta, window.location.hash, selection, hashReady.current);
    appliedHash.current = serializeHash(selection);
    hashReady.current = true;
    if (mode === "skip") return;
    const url = urlWithSelection(window.location.href, selection);
    history[mode === "replace" ? "replaceState" : "pushState"](null, "", url);
  }, [meta, selection]);

  useEffect(() => {
    if (meta !== null) document.title = pageTitle(meta, selection);
  }, [meta, selection]);

  const selectedKey = selectionHunkKey(selection);

  useEffect(() => {
    if (refreshId > 1) invalidateImages();
  }, [refreshId]);

  useEffect(() => {
    const hunkSeq = ++hunksSeqRef.current;
    if (selectedKey === null) {
      setPayloadFiles([]);
      setHunksKey(null);
      return;
    }
    let cancelled = false;
    setHunkError(null);
    void fetchHunks(selectedKey)
      .then((payload) => {
        if (!cancelled && hunkSeq === hunksSeqRef.current) {
          setPayloadFiles(payload.files);
          setHunksKey(selectedKey);
          setActiveHunk(0);
        }
      })
      .catch((cause: unknown) => {
        if (!cancelled && hunkSeq === hunksSeqRef.current) {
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
      if (sameSelection(next, selection) && inspector === null) return;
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
      if (meta === null) return;
      const restored = selectionFromHash(meta, window.location.hash);
      const canonical = serializeHash(restored);
      if (appliedHash.current === canonical) return;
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

  const openInspector = useCallback(
    (path: string) =>
      runViewTransition(() => setInspector({ path, mode: "file", side: "new" }), "scene"),
    [],
  );
  const closeInspector = useCallback(() => {
    if (inspector !== null) runViewTransition(() => setInspector(null), "scene");
  }, [inspector]);
  const { viewedKeys, setKeysViewed } = useViewedHunks(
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
    requestAnimationFrame(() =>
      requestAnimationFrame(() => {
        const main = mainRef.current;
        const target = (main ?? document).querySelector<HTMLElement>(`[data-hunk="${index}"]`);
        if (target === null || main === null) {
          target?.scrollIntoView({ block: "start", behavior: "instant" });
          return;
        }
        // Scroll the file header to the top of the main viewport (below its padding).
        main.scrollTo({
          top:
            target.getBoundingClientRect().top -
            main.getBoundingClientRect().top +
            main.scrollTop -
            8,
          behavior: "instant",
        });
      }),
    );
  }, []);
  const handleSetSplit = useCallback((next: boolean) => {
    setSplit((current) => {
      if (next && !current) setSplitRatio(0.5);
      return next;
    });
  }, []);
  const handleRefresh = useCallback(() => {
    void load();
  }, [load]);

  const groupFiles = useMemo(() => filesFromPayload(payloadFiles), [payloadFiles]);
  const visibleFiles = useMemo(() => (hunksLoading ? [] : groupFiles), [groupFiles, hunksLoading]);
  const whenDiff = (fn: () => void) => () => {
    if (inspector === null) fn();
  };
  const stepFile = (delta: -1 | 1) =>
    whenDiff(() => {
      const current = fileIndexAtHunk(groupFiles, activeHunk);
      const nextIndex =
        delta > 0
          ? Math.min(groupFiles.length - 1, Math.max(current, 0) + 1)
          : Math.max(0, (current === -1 ? 0 : current) - 1);
      const nextFile = groupFiles[nextIndex];
      if (nextFile !== undefined) scrollToHunk(nextFile.firstIndex);
    });

  const shortcuts: Partial<Record<string, Shortcut>> = {
    w: toggleWrap,
    b: () => {
      if (!narrow) toggleSidebar();
    },
    c: () => {
      if (linePinnedSources(meta?.document.sources).length > 0) {
        setShowComments((current) => !current);
      }
    },
    r: handleRefresh,
    o: () => selectFromNav({ kind: "overview" }),
    h: () => {
      if (meta?.changes !== undefined) selectFromNav({ kind: "changes" });
    },
    u: () => selectFromNav({ kind: REVIEW_BUCKETS.unassigned }),
    Escape: closeInspector,
    "[": { move: () => shiftSelection(meta, selection, selectFromNav, -1) },
    "]": { move: () => shiftSelection(meta, selection, selectFromNav, 1) },
    "{": { move: () => shiftPartSelection(meta, selection, selectFromNav, -1) },
    "}": { move: () => shiftPartSelection(meta, selection, selectFromNav, 1) },
    m: toggleMarkdownView,
    s: whenDiff(() => {
      setSplit((current) => {
        if (current) return false;
        setSplitRatio(0.5);
        return true;
      });
    }),
    j: stepFile(1),
    k: stepFile(-1),
    v: whenDiff(() => {
      const currentFile = visibleFiles[Math.max(0, fileIndexAtHunk(visibleFiles, activeHunk))];
      if (currentFile !== undefined) {
        const keys = fileViewedKeys(currentFile);
        setKeysViewed(keys, !areKeysViewed(keys, viewedKeys));
      }
    }),
  };

  const onKey = useEffectEvent((event: KeyboardEvent) => {
    if (event.metaKey || event.ctrlKey || event.altKey) return;
    if (
      event.target instanceof HTMLElement &&
      (event.target.isContentEditable || event.target.closest("input, textarea, select"))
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
    if (focusClaimKey === null) mainRef.current?.scrollTo({ top: 0 });
  }, [focusClaimKey, selection]);

  const selectedGroup = useMemo(
    () =>
      meta !== null && selection?.kind === "group"
        ? (meta.groups.find((group) => group.id === selection.id) ?? null)
        : null,
    [meta, selection],
  );
  const parts = useMemo(() => groupParts(meta?.groups ?? []), [meta]);
  const colorById = useMemo(() => colorIndexByGroupId(parts), [parts]);
  const strandIdx =
    isMixedReview(parts) && selectedGroup !== null ? colorById.get(selectedGroup.id) : undefined;
  const staleSourceIds = useMemo(
    () => new Set((meta?.staleSources ?? []).map((source) => source.id)),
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
    (source: Source) =>
      meta === null
        ? undefined
        : openTargetForSource(
            source,
            claims,
            meta.document,
            selection?.kind === "group" ? selection.id : undefined,
            renames,
          ),
    [claims, meta, renames, selection],
  );
  const openSource = useCallback(
    (source: Source) => {
      const target = targetForSource(source);
      if (target === undefined) return;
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
  const sourcesHandle = useMemo(
    () => ({
      byId: new Map((meta?.document.sources ?? []).map((source) => [source.id, source])),
      staleIds: staleSourceIds,
      onCite: openSource,
      onOpenSource: openSource,
      selectionForSource: (source: Source) =>
        targetForSource(source)?.selection ?? { kind: "overview" as const },
    }),
    [meta, openSource, staleSourceIds, targetForSource],
  );
  const toggleComments = useCallback(() => setShowComments((current) => !current), []);
  const onToggleComments = pinnedComments.length > 0 ? toggleComments : undefined;

  const ctxValue = useMemo<ReviewCtx | null>(() => {
    if (meta === null) return null;
    return {
      meta,
      selection,
      parts,
      viewedKeys,
      wrap,
      split,
      effectiveSplit: split && !narrow,
      splitRatio,
      busy: loading,
      refreshId,
      hunksLoading,
      hunkError,
      files: visibleFiles,
      activeHunk,
      comments: visibleComments,
      showComments,
      onToggleComments,
      focusCommentId: focusCommentId ?? undefined,
      focusClaimKey: focusClaimKey ?? undefined,
      inspector,
      sidebarOpen,
      selectedGroup,
      strandColor: strandIdx !== undefined ? partColor(strandIdx) : undefined,
      onSidebar: toggleSidebar,
      onSelect: selectFromNav,
      onOpenAttention: openAttention,
      onOpenFile: openInspector,
      onCloseInspector: closeInspector,
      setInspector,
      onWrap: toggleWrap,
      onSetSplit: handleSetSplit,
      onSplitRatio: setSplitRatio,
      onRefresh: handleRefresh,
      onSetViewed: setKeysViewed,
      onScrollToHunk: scrollToHunk,
    };
  }, [
    activeHunk,
    closeInspector,
    focusClaimKey,
    focusCommentId,
    handleRefresh,
    handleSetSplit,
    hunkError,
    hunksLoading,
    inspector,
    loading,
    meta,
    narrow,
    onToggleComments,
    openAttention,
    openInspector,
    parts,
    refreshId,
    scrollToHunk,
    selectFromNav,
    selectedGroup,
    selection,
    setKeysViewed,
    showComments,
    sidebarOpen,
    split,
    splitRatio,
    strandIdx,
    toggleSidebar,
    toggleWrap,
    viewedKeys,
    visibleComments,
    visibleFiles,
    wrap,
  ]);

  if (loading && meta === null) {
    return (
      <div className="px-10 py-8 text-muted-foreground">
        <p className="mb-5">
          <Logo />
        </p>
        <WaitMark layout="page" label={waitCopy.review} />
      </div>
    );
  }
  if (error !== null && meta === null) return <div className="px-10 py-8 text-warn">{error}</div>;
  if (meta === null || ctxValue === null) return null;

  return (
    <TooltipProvider delayDuration={400}>
      <ReviewProvider value={ctxValue}>
        <SourcesProvider value={sourcesHandle}>
          <AgentTargetProvider repo={meta.repo}>
            <ReviewCommentsProvider baseSha={meta.resolved.baseSha} headSha={meta.resolved.headSha}>
              <div className="flex h-full min-h-0 flex-col" aria-busy={loading || hunksLoading}>
                {narrow ? (
                  <MobileShell>
                    <ReviewStage mainRef={mainRef} compact />
                  </MobileShell>
                ) : (
                  <>
                    <Header />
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
                        <Sidebar />
                      </ResizablePanel>
                      <ResizableHandle withHandle />
                      <ResizablePanel
                        id="main"
                        defaultSize="80"
                        minSize="40%"
                        className="min-h-0 min-w-0"
                      >
                        <div className="h-full min-h-0 [[data-motion=scene]_&]:[view-transition-name:review-scene]">
                          <ReviewStage mainRef={mainRef} />
                        </div>
                      </ResizablePanel>
                    </ResizablePanelGroup>
                  </>
                )}
              </div>
            </ReviewCommentsProvider>
          </AgentTargetProvider>
        </SourcesProvider>
      </ReviewProvider>
    </TooltipProvider>
  );
}

function selectionHunkKey(selection: Selection | null): string | null {
  if (selection === null) return null;
  if (selection.kind === "group") return selection.id;
  if (selection.kind === REVIEW_BUCKETS.unassigned || selection.kind === REVIEW_BUCKETS.lockfiles) {
    return selection.kind;
  }
  return null;
}
