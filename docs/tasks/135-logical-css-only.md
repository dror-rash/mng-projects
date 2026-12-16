# Task 135: Logical CSS only: a lint rule, the sweep, and a Storybook direction toggle

- **Status:** done
- **Type:** refactor
- **Milestone:** M14 Hebrew and English
- **Epic:** none
- **Security review:** no (lint config and Storybook config only; no runtime dependency)
- **Zone / package:** `packages/config` (`eslint.mjs`, a unit test), `packages/ui` (`.storybook/preview.ts`, `table`, `stacked-bar`), `apps/shell`, `apps/dashboard` (8 places in all)
- **Feature file:** none (no scenario changes; the rule has a unit test)
- **Depends on:** task 094 (done). Can run alongside task 136. Task 096 and the translation tasks 097–100 start after it.

Split from task 096 on 2026-12-14 (tech lead).

## Why
Every layout class has to mirror on its own in Hebrew. Task 119's side menu already uses logical classes only; a lint rule keeps every new screen (M14's translations, M15) that way without a reviewer having to spot `ml-2`.

## Scope
- **Lint rule** in `packages/config/eslint.mjs`, applied by every app and package: a class string (string literals and template literals in JSX `className`, `cn(…)`, `cva(…)`) may not contain the physical Tailwind forms `ml-`, `mr-`, `pl-`, `pr-`, `left-`, `right-`, `inset-l-`, `inset-r-`, `text-left`, `text-right`, `border-l`, `border-r`, `rounded-l`, `rounded-r`, `rounded-tl`, `rounded-tr`, `rounded-bl`, `rounded-br`, `scroll-ml-`, `scroll-mr-`, `float-left`, `float-right` (with or without a `-` prefix or variant such as `md:`). Allowed after an `rtl:` or `ltr:` variant. The message names the logical form (`ms-`, `me-`, `ps-`, `pe-`, `start-`, `end-`, `text-start`, `text-end`, `border-s`, `border-e`, `rounded-s`, `rounded-e`, …).
- **Sweep:** the physical classes in the code today (8 places): `apps/shell/app/login/page.tsx` (`ml-1`), `apps/dashboard/app/projects/[projectId]/tasks/[taskId]/page.tsx` and `features/tasks/task-board.tsx` (`ml-2` before "Overdue"), `features/crews/crew-section.stories.tsx` (`ml-2`), `app/deleted/page.tsx` and `features/reading-forms/form-fields-section.tsx` (`text-right` on the actions cell), `packages/ui/src/components/table.tsx` (`text-left` on the header cell) and `packages/ui/src/components/stacked-bar.tsx` (`first:rounded-l last:rounded-r`: in Hebrew the chart's rounded ends are on the wrong side today), plus whatever else the rule finds.
- **Icons that point:** none do today (the menu's up-down chevron doesn't flip). The convention for new ones is in `docs/ARCHITECTURE.md` (added with this split): an icon that points left or right (chevron, arrow, "back") gets `rtl:-scale-x-100`. The reviewer checks it.
- **Storybook toolbar:** two globals in `packages/ui/.storybook/preview.ts`: direction (`ltr` / `rtl`) and language (`en` / `he`). A decorator sets `dir` and `lang` on the story's root and on `document.documentElement` (portals such as the `Sheet` render outside the root). Stories that set their own `dir="rtl"` wrapper today (task 119's) may keep it or drop it for the global; either is fine.

## Out of scope
- The Hebrew font, `dir="auto"`, the board and charts (task 096).
- Date and number formatting (task 136).
- Inline `style={{ left: … }}` and CSS files: none exist today outside `packages/ui/src/styles.css`, which has no physical properties; not covered by the rule.

## Acceptance criteria
- [ ] The rule refuses `ml-2`, `-mr-1`, `md:pl-4`, `left-0`, `text-right`, `border-l` and `rounded-tr-md` in a component, and allows `ms-2`, `start-0`, `text-start`, `rtl:ml-2`, `ltr:left-0`, and words that only contain the letters (`"html-left"` is not a class, but `"overflow-x-auto"` and `"ring-offset-2"` must not trip it) (`packages/config/eslint.test.ts`, Vitest + ESLint `Linter`).
- [ ] `pnpm lint` passes on the whole repo with the rule on; no `eslint-disable` added for it.
- [ ] Full unit and e2e suites: same counts before and after, plus the rule's tests.
- [ ] Storybook has the direction and language toolbar; `build-storybook` builds; QA switches it to RTL and runs axe on every story: 0 violations (count of stories in the PR).

## Security notes
No data, roles or runtime code paths change. No new dependency: the rule uses ESLint's built-in `no-restricted-syntax` (or a small local rule in `eslint.mjs`), and the test uses the `vitest` version the other packages already use.

## Approach (brief)
- **Counts first** (the `refactor` pipeline): record `pnpm test` and e2e counts on `main`.
- **Rule test first:** `eslint.test.ts` lints small snippets with the exported config; it fails until the rule exists. Prefer `no-restricted-syntax` with selectors on `JSXAttribute[name.name="className"] Literal` / `TemplateElement` and on `cn`/`cva` call arguments, and one regex anchored to class boundaries (start, whitespace or `:`), so `ring-offset-2` or `max-w-prose` don't match. Export the regex too, so the test covers it directly.
- **Then** turn the rule on and fix what it finds (one commit), then the Storybook decorator (one commit).
- No ADR: ADR-0011 already decides logical CSS only, and `docs/ARCHITECTURE.md` already states the convention.
- Reviewers: `reviewer` only.

## Test plan
- **Acceptance:** none new; the full suite must stay green with the same counts.
- **Unit:** `packages/config/eslint.test.ts` (add a `test` script to `packages/config`, so `pnpm test` runs it in CI).
- **Storybook:** every story in RTL with axe (QA).

## Open questions
None.

## Progress log
- 2026-12-14 – Split from task 096 (tech lead).
- 2026-12-14 – Started in lane 1 (`refactor/logical-css-only`). Runs alongside 135/136: `app/deleted/page.tsx`, the task page and `task-board.tsx` are touched by both, a line or two apart, so the second to merge rebases.
- 2026-12-14 – Baseline in lane 1 at d0cc909 (Node 23.6.0 here; `.nvmrc` wants 22): `pnpm lint` and `pnpm typecheck` pass (10/10 tasks). `pnpm test`: e2e 18, db 22, i18n 33, shell 4, storage 18, auth 79 passed; ui 54 passed in 1 of 22 files and dashboard 535 passed in 72 of 92 files, the other files crash on jsdom/undici under Node 23 (CI runs them). `pnpm --filter @repo/db test:db`: 208 passed (18 files). E2E baseline: CI on main at 7f069a4, 411 passed.
- 2026-12-14 – Rule, sweep and toolbar. `repo/logical-css` (a local rule in `packages/config/eslint.mjs`, with `PHYSICAL_CLASS` exported) checks string and template literals inside `className` and `cn`/`cva`/`clsx`/`twMerge` calls; it found exactly the 8 places listed in Scope, all swept (`ms-`, `text-start`/`text-end`, `rounded-s`/`rounded-e`). `packages/config` has a `test` script now (66 tests). Storybook: `withDirection` and the direction/language globals in `.storybook/direction.tsx` (6 tests, node environment so they run on any Node). The Sheet, Sidebar and SidebarMenu stories' page decorators forced `<html dir="ltr">` over the toolbar; their right-to-left stories now use `globals: { direction: "rtl" }`. axe on all 202 stories of the built Storybook in rtl/he (ad-hoc Playwright run, page-level rules `region`, `landmark-one-main`, `page-has-heading-one` off): `<html>` is rtl/he in all 202; the only violation is `label-content-name-mismatch` on the side menu's workspace button (10 stories), which is the same in ltr/en and predates this task (parked).
- 2026-12-14 – After, in lane 1: `pnpm lint` and `pnpm typecheck` pass (10/10, rule on, no `eslint-disable`). `pnpm test`: config 66 (new), e2e 18, db 22, i18n 33, shell 4, storage 18, auth 79; ui 60 passed in 2 of 23 files (54 + the 6 toolbar tests; the other 21 files still crash on jsdom under Node 23), dashboard 535 in 72 of 92 files (same as baseline). `test:db` 208. `build-storybook` builds. One local full e2e run ran while lane 2's e2e loaded the machine (load up to 117): 163 passed, 247 failed, nearly all 30 s timeouts, `ECONNRESET` and elements not found. By owner decision the full e2e suite runs on the PR's CI instead, not locally, so it was not rerun.
- 2026-12-14 – Fix round 1 (review: no blockers; security: Info only). The rule now checks cn/clsx/twMerge object keys (`cn({ "ml-2": on })`), refuses `scroll-pl-`/`scroll-pr-` (`scroll-ps-`/`scroll-pe-`), drops `inset-l-`/`inset-r-` (not Tailwind utilities), and points `left-1/2`/`right-1/2` to `inset-x-0 mx-auto` or an `ltr:`/`rtl:` pair; 69 rule tests. Doc comment in the rule and a clause in `docs/ARCHITECTURE.md` on what it doesn't see, the `rtl:`/`ltr:` escape and the Storybook toolbar. The Hebrew SidebarMenu story sets `language: "he"`; comment on `<html>` in `withDirection`. `state-matrix.tsx` in the shadcn skill uses `text-start`/`pe-4`. SEC-60 covers `packages/config`'s vitest.
- 2026-12-14 – QA PASS (lane 1): same unit counts or more, lint and typecheck 10/10, RTL axe over 202 stories with only the pre-existing workspace-button mismatch. Full e2e on CI (owner decision). In review.
- 2026-12-14 – Done: PR #166 merged (verify, e2e, security, deploy green).

## Parking lot
- Review 4: false positives are possible on string literals in non-class calls nested inside `cn(…)` or `className` (e.g. a comparison `side === "left-0"`). None in the code today.
- Review 8: `packages/config` has no `lint` or `typecheck` script of its own, so `eslint.mjs` and `eslint.test.ts` aren't linted or typechecked (predates this task).
- axe `label-content-name-mismatch` on the side menu's workspace button (`.p-1`, Components/Sidebar and Dashboard/SidebarMenu stories), in both directions: the accessible name doesn't contain the visible text. Predates task 135.
