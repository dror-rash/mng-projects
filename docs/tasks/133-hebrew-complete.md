# Task 133: Hebrew is complete – no screen text left in English

- **Status:** in-review
- **Type:** feature
- **Milestone:** M14 Hebrew and English
- **Epic:** none
- **Security review:** no (text and a lint rule only; no path from `docs/SECURITY.md`'s list, no new dependency)
- **Zone / package:** `apps/shell`, `apps/dashboard`, `packages/ui`, `packages/auth`, `e2e`, lint config in `packages/config`
- **Feature file:** `docs/features/language.feature` (`@task:133`)
- **Depends on:** tasks 095–100

Live progress (lane, step, blockers) is on the board: `python3 scripts/task.py show 133`.

## Why
The owner wants the whole app in Hebrew (2026-12-13). Tasks 097–100 translate the screens one area at a time. This
task makes sure nothing falls through the gaps between them, and that new English-only text can't come back.

## Scope
- **A guard against hard-coded text:** a lint rule (for example `i18next/no-literal-string` in JSX, or our own rule)
  in shell, dashboard, `packages/ui` and `packages/auth`. Covers JSX text and the `aria-label`, `title`, `placeholder`
  and `alt` attributes, with a short allowlist (brand names, units, test files, stories). `pnpm lint` fails on new
  English-only text.
- **What falls between 097–100:**
  - page titles (`metadata` / `generateMetadata`)
  - error and not-found pages (`error.tsx`, `global-error.tsx`, `not-found.tsx`)
  - toasts, confirmation dialogs, empty states and loading text
  - text that `packages/ui` and `packages/auth` components show (`SignOutButton`, dialogs)
  - server action errors that reach the page
  - the demo seed's visible names, if Hebrew demo data is wanted (owner)
- **Owner review:** a Hebrew run of `pnpm --filter @repo/e2e screenshots` (every page and form, error states included)
  for the owner to review the wording. Wording changes are `docs(features):` / catalogue commits.

## Out of scope
- `apps/example-zone`: it is the template zone, not the product (owner to confirm).
- Generated customer documents (quote, work order, report): each is bilingual by design in its own milestone
  (M15 107, M16, M17).
- Email text: the app sends no email yet (Later: External services).

## Acceptance criteria
- [x] In Hebrew, the browser tab title of the overview, a project page and the customers page is in Hebrew.
- [x] In Hebrew, the not-found page and the error page are in Hebrew.
- [x] `pnpm lint` fails on a new English string in a dashboard component, and passes on the whole repo.
- [ ] The Hebrew screenshots are attached to the PR, and the owner has signed off on the wording (pending: owner).
- [x] Every existing scenario passes unchanged in English.

## Security notes
Text and lint only; no data, roles or queries change. No security-sensitive paths. Error text must stay generic in
both languages (don't reveal whether an email has an account; see SEC-09).

## Approach (brief)
Add the lint rule as a warning first, so it lists what's left after 097–100 merge. Translate that list, then switch the
rule to an error. Catalogue parity (`catalogueDifferences`) already keeps `en` and `he` in step.

Tech lead (2026-12-18):
- The rule is our own, `repo/no-literal-text` in `packages/config/eslint.mjs` next to `repo/logical-css` (no new
  dependency). It refuses text with a letter in any script (Hebrew typed into a component is as wrong as English) in
  JSX text, string children, the four attributes and `export const metadata`'s `title` / `description`. The
  allowlist is `LITERAL_TEXT_ALLOWED` (Waypoint, its "W" mark, byte units); tests, stories and `.storybook` are not
  checked. It is a config block, `literalText`, that shell, dashboard, `packages/ui` and `packages/auth` add, so
  `apps/example-zone` stays out.
- Titles: each zone's root layout has `generateMetadata` with a translated default and a `"%s · Waypoint"` template;
  the overview, All projects, the customers page and a project page set their own title (the project's name isolated,
  task 096). Other pages keep the zone's default title for now (parking lot).
- The dashboard gets its own `app/not-found.tsx` (Next's built-in 404 is English only), worded like the shell's, so
  every `notFound()` without a nearer page and every unknown `/dashboard/…` address is translated.
- `error.tsx` is a client component outside any page's `ClientMessages`: the root layout gives it the `errorPage`
  namespace.
- `packages/ui` components take their text as props (ADR-0011): `ThemeToggle` gets translated labels (`ui.theme`).
- Server answers that reached the page in English become catalogue keys: `projectRestoreBlock` (Deleted) and the
  stage bar's "Choose a stage".

## Test plan
- Acceptance: `language.feature` `@task:133` (tab titles, not-found, error page in Hebrew).
- Unit/component: the lint rule's allowlist; parity tests unchanged.
- Storybook: stories render with the Hebrew catalogue.

## Progress log
- 2026-12-13 – Drafted at the owner's request to make Hebrew the next priority.
- 2026-12-18 – Started (orchestrator, cloud session). Readiness: depends on 095–100 and 142, all merged. Scope defaults
  **assumed, owner to confirm**: `apps/example-zone` out of scope; no Hebrew demo data (parking lot); wording is
  natural, professional Israeli Hebrew for contractors and engineers, error text generic (SEC-09).
- 2026-12-18 – Spec: five `@task:133` scenarios in `language.feature` (tab titles in Hebrew and English, the
  dashboard's not-found page and the error page in Hebrew, the menu's theme switch in Hebrew), red for the right
  reasons (title "Waypoint Dashboard", Next's English 404, "Something went wrong", "Light").
- 2026-12-18 – Green. The rule as a warning listed 10 places (shell and dashboard titles, the dashboard error page,
  the nav's name, the website placeholder, `ConfirmByName`'s English default, `ThemeToggle`'s "Theme"); with the
  English that reached pages through other routes (Next's English-only 404 in the dashboard, `ThemeToggle`'s
  Light/Dark/System, `projectRestoreBlock`, the stage bar's "Choose a stage", login and sign-up titles) 20 strings
  were added to each language (dashboard 12, shell 4, `packages/ui` 4), then the rule became an error. A walk of
  40 Hebrew pages over the demo data (screenshots not committed) found no English left but typed data, the
  language switch's "English" and "Language" (on purpose, task 094), byte units and "UTC" after note times.
- 2026-12-18 – Review (orchestrator, own diff): ARCHITECTURE.md updated. No security-sensitive path beyond
  `packages/auth/eslint.config.mjs` (lint config only); the project title reads the project through
  `getProjectForUser` (`canSeeProject`, `withAccess`) and shows nothing for a project I can't see.

## Parking lot
- Hebrew demo data (the demo seed's customer, site and project names): **assumed not wanted, owner to confirm**.
- "UTC" after a note's time (`notes.at`, `deleted.at`) stays Latin in Hebrew: owner to say if it should read "שעון UTC" or go.
- Titles for the remaining pages (task page, customer and site pages, forms, settings…): they show the zone's
  translated default title for now.
- Splitting `messages/<locale>.json` into one file per feature, so the translation lanes don't conflict on one JSON
  file (planner decides before 097–100 start in parallel).
