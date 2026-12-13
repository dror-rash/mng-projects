# Task 133: Hebrew is complete – no screen text left in English

- **Status:** todo
- **Type:** feature
- **Milestone:** M14 Hebrew and English
- **Epic:** none
- **Security review:** no (text and a lint rule only; tech-lead confirms)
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
- [ ] In Hebrew, the browser tab title of the overview, a project page and the customers page is in Hebrew.
- [ ] In Hebrew, the not-found page and the error page are in Hebrew.
- [ ] `pnpm lint` fails on a new English string in a dashboard component, and passes on the whole repo.
- [ ] The Hebrew screenshots are attached to the PR, and the owner has signed off on the wording.
- [ ] Every existing scenario passes unchanged in English.

## Security notes
Text and lint only; no data, roles or queries change. No security-sensitive paths. Error text must stay generic in
both languages (don't reveal whether an email has an account; see SEC-09).

## Approach (brief)
Add the lint rule as a warning first, so it lists what's left after 097–100 merge. Translate that list, then switch the
rule to an error. Catalogue parity (`catalogueDifferences`) already keeps `en` and `he` in step.

## Test plan
- Acceptance: `language.feature` `@task:133` (tab titles, not-found, error page in Hebrew).
- Unit/component: the lint rule's allowlist; parity tests unchanged.
- Storybook: stories render with the Hebrew catalogue.

## Progress log
- 2026-12-13 – Drafted at the owner's request to make Hebrew the next priority.

## Parking lot
- Splitting `messages/<locale>.json` into one file per feature, so the translation lanes don't conflict on one JSON
  file (planner decides before 097–100 start in parallel).
