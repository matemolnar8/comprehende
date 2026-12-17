import { useEffect, useState } from "react";
import { ChevronDownIcon, SparkleIcon } from "lucide-react";
import { Button } from "@/components/ui/button.tsx";
import { ButtonGroup } from "@/components/ui/button-group.tsx";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu.tsx";
import { Tip } from "@/components/ui/tooltip.tsx";
import {
  AGENT_TARGET_IDS,
  AGENT_TARGETS,
  agentLink,
  useAgentTarget,
} from "../lib/agent-targets.ts";
import { copyText } from "../lib/copy-text.ts";
import { cn } from "../lib/utils.ts";

const ASK_ABOUT = {
  overview: "about this review",
  group: "about this group",
  question: "about this question",
  comments: "with your comments",
} as const;
const LABELS: Record<keyof typeof ASK_ABOUT, string> = {
  overview: "Ask agent",
  group: "Ask agent",
  question: "Ask",
  comments: "Send to agent",
};

export function AskAgent({ prompt, scope }: { prompt: string; scope: keyof typeof ASK_ABOUT }) {
  const { target, setTarget, repo } = useAgentTarget();
  const [copied, setCopied] = useState(false);
  const about = ASK_ABOUT[scope];
  const question = scope === "question";
  const link = agentLink(target, prompt, repo);
  const hint =
    link === null
      ? `Copy a prompt ${about} for your coding agent`
      : `Open a prompt ${about} in ${AGENT_TARGETS[target].label}`;

  useEffect(() => setCopied(false), [prompt, target]);
  useEffect(() => {
    if (!copied) return;
    const id = window.setTimeout(() => setCopied(false), 1600);
    return () => window.clearTimeout(id);
  }, [copied]);

  const tone = cn(
    "bg-card text-foreground data-[state=open]:bg-accent [&_svg]:text-muted-foreground",
    question && "-my-1 h-7 px-2 has-[>svg]:px-2",
  );
  const content = (
    <>
      <SparkleIcon aria-hidden className="size-3.5" />
      <span>{copied ? "Copied" : LABELS[scope]}</span>
    </>
  );
  const main = {
    size: "sm",
    variant: "outline",
    className: tone,
    "aria-label": copied ? "Copied" : `${question ? "Ask agent" : LABELS[scope]} ${about}`,
  } as const;

  return (
    <ButtonGroup className="shrink-0" data-cta="ask">
      <Tip label={copied ? "Copied" : hint}>
        {link === null ? (
          <Button
            {...main}
            type="button"
            aria-live="polite"
            onClick={() => {
              setCopied(true);
              void copyText(prompt).catch((cause: unknown) => {
                setCopied(false);
                console.error(cause);
              });
            }}
          >
            {content}
          </Button>
        ) : (
          <Button {...main} asChild>
            <a href={link}>{content}</a>
          </Button>
        )}
      </Tip>
      {question ? null : (
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button
              type="button"
              size="sm"
              variant="outline"
              className={cn("px-1.5 has-[>svg]:px-1.5", tone)}
              aria-label="Choose where to ask"
            >
              <ChevronDownIcon aria-hidden className="size-3.5" />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end">
            <DropdownMenuLabel>Where to ask</DropdownMenuLabel>
            <DropdownMenuRadioGroup
              value={target}
              onValueChange={(value) => {
                const next = AGENT_TARGET_IDS.find((id) => id === value);
                if (next !== undefined) setTarget(next);
              }}
            >
              {AGENT_TARGET_IDS.map((id) => (
                <DropdownMenuRadioItem key={id} value={id}>
                  {AGENT_TARGETS[id].label}
                </DropdownMenuRadioItem>
              ))}
            </DropdownMenuRadioGroup>
          </DropdownMenuContent>
        </DropdownMenu>
      )}
    </ButtonGroup>
  );
}
