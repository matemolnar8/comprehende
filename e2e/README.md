# E2E Suite Conventions

The Playwright suite under `e2e/` is split by role:

- `e2e/fixtures.ts` — strict `test` fixture (fails on uncaught page errors, console errors, or failed API/5xx responses) and shared timing/route helpers.
- `e2e/components/` — reusable scoped UI widgets composed onto pages.
- `e2e/pages/` — route-level page objects built on `ReviewAppPage`.
- `e2e/matchers/` + `e2e/expect.ts` — domain matchers merged with Playwright's `expect`, verified at compile time by `e2e/expect.types.ts`.

## Conventions

- **Domain-keyed and JS-idiomatic collections.** Use `.named(...)` for named items (`group.files.named("src/app.ts")`, `group.imageFiles.named("images/wider.png")`, `overview.groups.named("App export")`), and `.first` / `.at(index)` where positional access is needed (such as `group.files` and `readme.codeBlocks`).
- **Wrap actions in `test.step`.** Every user action, page `open()` factory, and pre-composed flow runs inside `test.step(...)` so Playwright reports read as the user journey.
- **No one-line locator wrappers in matchers.** Add a custom matcher only for page-wide invariants, multi-component/coupled states (such as `toBeViewedAndCollapsed`, `toShowExpandedAttention`, or `toShowPromptMode`), or non-trivial browser checks (pixel sampling, gutter alignment, golden screenshots). For single-locator checks, assert directly on the exposed locator with Playwright's built-in matchers.
- **Compile-time `.not` safety.** Multi-assertion matchers built with `runExpectation` return `PositiveOnlyMatcherResult`, which `e2e/expect.ts` strips from `.not`, `.soft(...).not`, `.configure()(...).not`, `.resolves.not`, `.rejects.not`, and `.poll(...).not`. Matchers that intentionally support negation use `runReversibleExpectation` with an explicit `negative` check so `.not` auto-retries cleanly without 30-second stalls or partial-state false passes.
