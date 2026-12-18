# Theme

Match the UI to a project's design via a plain CSS-colour JSON file at `.comprehende/theme.json` in the repo root (or `~/.comprehende/theme.json` only if the user explicitly asks for a global theme; repo wins without merging; exports carry both; `<cli>` from SKILL.md).

```json
{
  "radius": "0.5rem",
  "light": { "background": "#f8fafc", "primary": "#b45309", "primary-foreground": "#ffffff" },
  "dark": { "background": "#0f172a", "primary": "#fbbf24", "primary-foreground": "#020617" }
}
```

All keys are optional (omitted keep defaults). Values are literal CSS colours (hex, `rgb()`, `hsl()`, `oklch()`); `radius` is `rem` or `px`.

- **Surfaces:** `background`, `card`, `popover`, `secondary`, `muted`, `accent`, `border`, `input`.
- **Text:** `foreground`, `card-foreground`, `popover-foreground`, `secondary-foreground`, `accent-foreground`, `muted-foreground`.
- **Brand:** `primary`, `primary-foreground`, `ring`.
- **Semantic / Stories / Diff:** `add`, `del`, `warn`, `destructive`, `moved`; `strand-0`..`strand-5`; `diff-canvas`, `diff-fg`, `diff-add-line`, `diff-add-num`, `diff-add-word`, `diff-del-line`, `diff-del-num`, `diff-del-word`, `diff-hunk`, `diff-hover`.

1. **Read tokens.** Run one `git grep` for definitions (`--background:`, `--primary:`, `@theme`, `colors:`, excluding vendor dirs), read defining files whole, and resolve package palette refs from installed packages or docs.
2. **Map colours.** Map surface, text, brand tokens, and `radius` (fallback to nearest role) for both `light` and `dark` (invert surface/text lightness and adjust `primary`/`primary-foreground` if one mode exists). Keep `add` green and `del` red; only set `add`/`del`/`strand-*`/`diff-*` if the project defines them. Shift `warn` away from amber if `primary` is near amber. Target WCAG 4.5:1 contrast.
3. **Write and check.** Confirm first if writing outside the repo (`~/.comprehende/theme.json`) or overwriting an existing file was not already requested, then write the JSON file and run `<cli> theme`; fix schema errors and adjust or surface contrast warnings until it prints `ok` and the path.
4. **Hand over.** Report the path; `serve`/`export` uses it (reload updates `serve`), and committing shares it.
