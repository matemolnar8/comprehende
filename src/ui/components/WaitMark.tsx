import { cn } from "@/lib/utils.ts";
import { useDelayedFlag, WAIT_REVEAL_MS } from "../lib/wait.ts";
import styles from "./WaitMark.module.css";

export function WaitMark({
  label,
  layout = "well",
  delayMs = layout === "page" ? 0 : WAIT_REVEAL_MS,
  className,
}: {
  label: string;
  layout?: "page" | "well" | "inline";
  delayMs?: number;
  className?: string;
}) {
  const visible = useDelayedFlag(true, delayMs);
  if (!visible) return null;
  const inline = layout === "inline";
  const Tag = inline ? "span" : "div";
  return (
    <Tag
      className={cn(
        "flex items-center gap-3",
        layout === "well" && "px-3 py-5",
        inline && "shrink-0 gap-0",
        className,
      )}
      role={inline ? undefined : "status"}
      aria-live={inline ? undefined : "polite"}
    >
      <span
        className={cn("flex shrink-0 gap-[0.28rem]", inline ? "h-[1.1rem]" : "h-7")}
        aria-hidden
      >
        {(["del", "add"] as const).map((kind) => (
          <span
            key={kind}
            className={cn(
              "relative h-full overflow-hidden rounded-[1px]",
              inline ? "w-0.5" : "w-[3px]",
              kind === "del" ? "bg-del/38" : "bg-add/38",
            )}
          >
            <span
              className={cn(
                "absolute inset-x-0 top-[28%] h-[44%] rounded-[inherit]",
                styles.walker,
                kind === "del" ? "bg-del" : "bg-add",
              )}
            />
          </span>
        ))}
      </span>
      {inline ? (
        <span className="sr-only">{label}</span>
      ) : (
        <p className="m-0 font-mono text-[11px] tracking-wide text-muted-foreground">{label}</p>
      )}
    </Tag>
  );
}
