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
import { Kbd } from "@/components/ui/kbd.tsx";
import { Tip } from "@/components/ui/tooltip.tsx";
import { useReview } from "../lib/review-ctx.tsx";
import {
  nextThemePreference,
  pickThemeChoice,
  useMonoFont,
  useTheme,
  type ThemeChoice,
  type ThemePreference,
} from "../lib/theme.ts";
import { cn } from "../lib/utils.ts";

const THEME_LABELS: Record<ThemePreference, string> = {
  auto: "Follow system",
  light: "Light",
  dark: "Dark",
};
const THEME_CHOICES: readonly ThemePreference[] = ["auto", "light", "dark"];
const COLOUR_LABELS: Record<ThemeChoice, string> = {
  project: "Project",
  user: "User",
  default: "Default",
};
const THEME_ICONS: Record<ThemePreference, LucideIcon> = {
  auto: SunMoonIcon,
  light: SunIcon,
  dark: MoonIcon,
};

export function DisplayMenu({
  onRefresh,
  labelClassName,
  triggerClassName,
}: {
  onRefresh?: () => void;
  labelClassName?: string;
  triggerClassName?: string;
}) {
  const { meta, wrap, onWrap, showComments, onToggleComments } = useReview();
  const { preference, setPreference, themeChoice, setThemeChoice } = useTheme();
  const colourChoices: ThemeChoice[] = [...meta.themes.map((theme) => theme.source), "default"];
  const { font, toggleMonoFont } = useMonoFont();

  return (
    <DropdownMenu>
      <Tip label="Wrap, comments, code font, colours, theme">
        <DropdownMenuTrigger asChild>
          <Button
            type="button"
            size="sm"
            variant="ghost"
            className={cn(
              "text-muted-foreground hover:text-foreground data-[state=open]:bg-accent data-[state=open]:text-foreground [&_svg]:size-3.5",
              triggerClassName,
            )}
          >
            <SlidersHorizontalIcon />
            <span className={labelClassName}>Display</span>
          </Button>
        </DropdownMenuTrigger>
      </Tip>
      <DropdownMenuContent align="end" className="min-w-60">
        <DropdownMenuLabel>Code</DropdownMenuLabel>
        <DropdownMenuCheckboxItem checked={wrap} onCheckedChange={onWrap}>
          <ItemText shortcut="w">Wrap long lines</ItemText>
        </DropdownMenuCheckboxItem>
        {onToggleComments !== undefined ? (
          <DropdownMenuCheckboxItem checked={showComments} onCheckedChange={onToggleComments}>
            <ItemText shortcut="c">Show review comments</ItemText>
          </DropdownMenuCheckboxItem>
        ) : null}
        <DropdownMenuCheckboxItem checked={font === "iosevka"} onCheckedChange={toggleMonoFont}>
          <ItemText>Iosevka for code</ItemText>
        </DropdownMenuCheckboxItem>
        {meta.themes.length > 0 ? (
          <>
            <DropdownMenuSeparator />
            <DropdownMenuLabel>Colours</DropdownMenuLabel>
            <DropdownMenuRadioGroup
              value={pickThemeChoice(meta.themes, themeChoice)}
              onValueChange={(value) => {
                const next = colourChoices.find((choice) => choice === value);
                if (next !== undefined) setThemeChoice(next);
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
            if (next !== undefined) setPreference(next);
          }}
        >
          {THEME_CHOICES.map((choice) => (
            <DropdownMenuRadioItem key={choice} value={choice}>
              {THEME_LABELS[choice]}
            </DropdownMenuRadioItem>
          ))}
        </DropdownMenuRadioGroup>
        {onRefresh !== undefined ? (
          <>
            <DropdownMenuSeparator />
            <DropdownMenuItem className="pl-8" onSelect={onRefresh}>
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

export function ThemeButton() {
  const { preference, system, setPreference } = useTheme();
  const next = nextThemePreference(preference, system);
  const label = `Theme: ${THEME_LABELS[preference]}. Next: ${THEME_LABELS[next]}`;
  const Icon = THEME_ICONS[preference];
  return (
    <Tip label={label}>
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
    </Tip>
  );
}

const ItemText = ({ children, shortcut }: { children: ReactNode; shortcut?: string }) => (
  <span className="flex flex-1 items-center gap-4">
    <span className="flex-1">{children}</span>
    {shortcut !== undefined ? (
      <DropdownMenuShortcut className="tracking-normal max-[800px]:hidden">
        <Kbd>{shortcut}</Kbd>
      </DropdownMenuShortcut>
    ) : null}
  </span>
);
