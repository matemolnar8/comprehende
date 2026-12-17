import type { ReactNode } from "react";
import {
  MoonIcon,
  RotateCwIcon,
  SlidersHorizontalIcon,
  SunIcon,
  SunMoonIcon,
  type LucideIcon,
} from "lucide-react";
import { Button } from "@/components/ui/button.tsx";
import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuShortcut,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu.tsx";
import { useMonoFont } from "@/lib/MonoFontProvider.tsx";
import { useTheme } from "@/lib/ThemeProvider.tsx";
import { pickThemeChoice, type ThemeChoice } from "@/lib/custom-theme.ts";
import type { ReviewMeta } from "../api.ts";
import { cn } from "@/lib/utils.ts";
import { nextThemePreference, type ThemePreference } from "../lib/theme.ts";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip.tsx";
import { Kbd } from "./Kbd.tsx";

const THEME_LABELS = {
  auto: "Follow system",
  light: "Light",
  dark: "Dark",
} satisfies Record<ThemePreference, string>;

const THEME_CHOICES: readonly ThemePreference[] = ["auto", "light", "dark"];

const COLOUR_LABELS = {
  project: "Project",
  user: "User",
  default: "Default",
} satisfies Record<ThemeChoice, string>;

const THEME_ICONS = {
  auto: SunMoonIcon,
  light: SunIcon,
  dark: MoonIcon,
} satisfies Record<ThemePreference, LucideIcon>;

/** Display settings that do not change what the review says: wrap, comments, code font, colours, theme. */
export function DisplayMenu(props: {
  wrap: boolean;
  onWrap: () => void;
  /** The review's theme files. With none, the menu has no colour choice. */
  themes: ReviewMeta["themes"];
  /** Where the header has no Refresh button of its own, the menu carries it. */
  onRefresh?: () => void;
  comments?: boolean;
  onComments?: () => void;
  labelClassName?: string;
  triggerClassName?: string;
}) {
  const { preference, setPreference, themeChoice, setThemeChoice } = useTheme();
  const colourChoices: ThemeChoice[] = [...props.themes.map((theme) => theme.source), "default"];
  const { font, toggleMonoFont } = useMonoFont();
  return (
    <DropdownMenu>
      <Tooltip>
        <TooltipTrigger asChild>
          <DropdownMenuTrigger asChild>
            <Button
              type="button"
              size="sm"
              variant="ghost"
              className={cn(
                "text-muted-foreground hover:text-foreground data-[state=open]:bg-accent data-[state=open]:text-foreground [&_svg]:size-3.5",
                props.triggerClassName,
              )}
            >
              <SlidersHorizontalIcon />
              <span className={props.labelClassName}>Display</span>
            </Button>
          </DropdownMenuTrigger>
        </TooltipTrigger>
        <TooltipContent>Wrap, comments, code font, colours, theme</TooltipContent>
      </Tooltip>
      <DropdownMenuContent align="end" className="min-w-60">
        <DropdownMenuLabel>Code</DropdownMenuLabel>
        <DropdownMenuCheckboxItem checked={props.wrap} onCheckedChange={props.onWrap}>
          <ItemText shortcut="w">Wrap long lines</ItemText>
        </DropdownMenuCheckboxItem>
        {props.onComments !== undefined ? (
          <DropdownMenuCheckboxItem
            checked={props.comments === true}
            onCheckedChange={props.onComments}
          >
            <ItemText shortcut="c">Show review comments</ItemText>
          </DropdownMenuCheckboxItem>
        ) : null}
        <DropdownMenuCheckboxItem checked={font === "iosevka"} onCheckedChange={toggleMonoFont}>
          <ItemText>Iosevka for code</ItemText>
        </DropdownMenuCheckboxItem>
        {props.themes.length > 0 ? (
          <>
            <DropdownMenuSeparator />
            <DropdownMenuLabel>Colours</DropdownMenuLabel>
            <DropdownMenuRadioGroup
              value={pickThemeChoice(props.themes, themeChoice)}
              onValueChange={(value) => {
                const next = colourChoices.find((choice) => choice === value);
                if (next !== undefined) {
                  setThemeChoice(next);
                }
              }}
            >
              {colourChoices.map((choice) => (
                <DropdownMenuRadioItem key={choice} value={choice}>
                  {COLOUR_LABELS[choice]}
                </DropdownMenuRadioItem>
              ))}
            </DropdownMenuRadioGroup>
          </>
        ) : null}
        <DropdownMenuSeparator />
        <DropdownMenuLabel>Theme</DropdownMenuLabel>
        <DropdownMenuRadioGroup
          value={preference}
          onValueChange={(value) => {
            const next = THEME_CHOICES.find((choice) => choice === value);
            if (next !== undefined) {
              setPreference(next);
            }
          }}
        >
          {THEME_CHOICES.map((choice) => (
            <DropdownMenuRadioItem key={choice} value={choice}>
              {THEME_LABELS[choice]}
            </DropdownMenuRadioItem>
          ))}
        </DropdownMenuRadioGroup>
        {props.onRefresh !== undefined ? (
          <>
            <DropdownMenuSeparator />
            <DropdownMenuItem inset onSelect={props.onRefresh}>
              <span className="pointer-events-none absolute left-2 flex size-3.5 items-center justify-center">
                <RotateCwIcon aria-hidden className="size-3.5" />
              </span>
              <ItemText shortcut="r">Refresh</ItemText>
            </DropdownMenuItem>
          </>
        ) : null}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

/** Shows the current theme. A click steps to `nextThemePreference`. */
export function ThemeButton() {
  const { preference, system, setPreference } = useTheme();
  const next = nextThemePreference(preference, system);
  const label = `Theme: ${THEME_LABELS[preference]}. Next: ${THEME_LABELS[next]}`;
  const Icon = THEME_ICONS[preference];
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <Button
          type="button"
          size="icon-sm"
          variant="ghost"
          aria-label={label}
          onClick={() => setPreference(next)}
          className="text-muted-foreground hover:text-foreground"
        >
          <Icon />
        </Button>
      </TooltipTrigger>
      <TooltipContent>{label}</TooltipContent>
    </Tooltip>
  );
}

function ItemText(props: { children: ReactNode; shortcut?: string }) {
  return (
    <span className="flex flex-1 items-center gap-4">
      <span className="flex-1">{props.children}</span>
      {props.shortcut !== undefined ? (
        <DropdownMenuShortcut className="tracking-normal max-[800px]:hidden">
          <Kbd>{props.shortcut}</Kbd>
        </DropdownMenuShortcut>
      ) : null}
    </span>
  );
}
