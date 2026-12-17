import { useState, type ReactNode } from "react";
import { PanelLeftIcon } from "lucide-react";
import { shortSha } from "../api.ts";
import { Button } from "@/components/ui/button.tsx";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet.tsx";
import { useReview } from "../lib/review-ctx.tsx";
import { reviewReadingPaths } from "../lib/viewed-files.ts";
import { DisplayMenu } from "./DisplayMenu.tsx";
import { GroupNav, GroupPosition } from "./Header.tsx";
import { ReadingMark } from "./ReadingMark.tsx";
import { Sidebar } from "./Sidebar.tsx";
import { CommentsSheet } from "./YourComments.tsx";

export function MobileShell({ children }: { children: ReactNode }) {
  const { meta, viewedPaths, onSelect, onRefresh } = useReview();
  const [open, setOpen] = useState(false);

  return (
    <Sheet open={open} onOpenChange={setOpen}>
      <div className="flex h-full min-h-0 flex-col">
        <header className="flex h-14 shrink-0 items-center border-b border-border bg-card px-1">
          <SheetTrigger asChild>
            <Button type="button" size="sm" variant="ghost" className="h-11 text-muted-foreground">
              <PanelLeftIcon />
              Groups
            </Button>
          </SheetTrigger>
          <div className="flex min-w-0 flex-1 flex-col px-1">
            <GroupPosition className="truncate" />
            <span className="truncate font-mono text-xs text-muted-foreground">
              {shortSha(meta.resolved.baseSha)} → {shortSha(meta.resolved.headSha)}
            </span>
          </div>
          <GroupNav
            className="gap-0"
            buttonClassName="size-10 text-foreground disabled:text-muted-foreground"
          />
          <CommentsSheet triggerClassName="h-11" />
          <DisplayMenu onRefresh={onRefresh} triggerClassName="h-11" />
        </header>
        <div className="min-h-0 flex-1 [[data-motion=scene]_&]:[view-transition-name:review-scene]">
          {children}
        </div>
        <SheetContent side="left" className="gap-0 p-0">
          <SheetHeader className="gap-0.5 border-b border-border pr-12">
            <SheetTitle>Groups</SheetTitle>
            <SheetDescription asChild>
              <div className="flex items-center gap-2">
                <span className="font-mono text-xs text-foreground/70">
                  {shortSha(meta.resolved.baseSha)}...{shortSha(meta.resolved.headSha)}
                </span>
                <span aria-hidden className="text-muted-foreground">
                  ·
                </span>
                <ReadingMark paths={reviewReadingPaths(meta)} viewed={viewedPaths} noun />
              </div>
            </SheetDescription>
          </SheetHeader>
          <Sidebar
            compact
            className="min-h-0 flex-1"
            onPick={(picked) => {
              onSelect(picked);
              setOpen(false);
            }}
          />
        </SheetContent>
      </div>
    </Sheet>
  );
}
