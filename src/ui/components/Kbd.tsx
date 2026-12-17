import { Kbd, KbdGroup } from "@/components/ui/kbd.tsx";

export { Kbd, KbdGroup };

export function HintWithKey(props: { text: string; shortcut: string }) {
  return (
    <span className="flex items-center gap-2">
      {props.text}
      <Kbd>{props.shortcut}</Kbd>
    </span>
  );
}
