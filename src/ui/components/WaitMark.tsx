import { cn } from "@/lib/utils.ts";
import { useDelayedFlag, WAIT_REVEAL_MS } from "../lib/wait.ts";
import styles from "./WaitMark.module.css";

export function WaitMark({ label, layout = "well" }: { label: string; layout?: "page" | "well" }) {
  const visible = useDelayedFlag(layout === "page" ? 0 : WAIT_REVEAL_MS);
  if (!visible) return null;
  return (
    <div
      className={cn("flex items-center gap-3", layout === "well" && "px-3 py-5")}
      role="status"
      aria-live="polite"
    >
      <span className="flex h-7 shrink-0 gap-[0.28rem]" aria-hidden>
        {(["del", "add"] as const).map((kind) => (
          <span
            key={kind}
            className={cn(
              "relative h-full w-[3px] overflow-hidden rounded-[1px]",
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
      <p className="m-0 font-mono text-[11px] tracking-wide text-muted-foreground">{label}</p>
    </div>
  );
}
