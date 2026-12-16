# Task 136: Dates and numbers by language (`@repo/i18n` formatters)

- **Status:** done
- **Type:** feature
- **Milestone:** M14 Hebrew and English
- **Epic:** none
- **Security review:** no
- **Zone / package:** `packages/i18n` (new `format.ts` and its test), `apps/dashboard` (the 7 files below), `e2e`
- **Feature file:** `docs/features/language.feature` (`@task:136`: "Dates follow the language")
- **Depends on:** task 094 (done; the locale on every request); ADR-0011. Can run alongside tasks 135 and 096.

Split from task 096 on 2026-12-14 (tech lead).

## Why
In Hebrew a due date has to read the Israeli way ("18.11.2026"). Today every date is formatted in English in place, and two lists use the server's own time zone (`toLocaleDateString()` with no options).

## Scope
- **Formatters in `@repo/i18n`**, each taking the value and the `Locale`, always `timeZone: "UTC"` (ADR-0007 pending, task 041), `he` → `he-IL`, `en` → `en-US`:
  - `formatDay` for tables and fields: `he` "18.11.2026", `en` "Nov 18, 2026" (today's `dateStyle: "medium"`);
  - `formatDayShort` for cards without the year: `he` "18.11", `en` "Nov 18";
  - `formatDayLong` for headings: `he` "18 בנובמבר 2026", `en` "November 18, 2026";
  - `formatDateTime` for stamps: `he` "18.11.2026, 14:05", `en` "Nov 18, 2026, 2:05 PM";
  - `formatNumber` for counts and percentages (`he-IL` / `en-US` grouping).
  They accept a `Date` or a calendar date string (`YYYY-MM-DD`, as `due-dates.ts` stores it) and cache one `Intl` formatter per locale and style.
- **Call sites** (every `toLocaleDateString` / `Intl.DateTimeFormat` in the zones):
  - `apps/dashboard/features/tasks/due-dates.ts` (`formatDueDate`: `LONG`, `SHORT`; it takes the locale and its callers pass it: the task page, My tasks, the board, the reading page);
  - `apps/dashboard/app/workspace/page.tsx`, `app/deleted/page.tsx`;
  - `features/organizations/notes/notes-section.tsx`, `features/attachments/reports-section.tsx`;
  - `features/projects/project-list.tsx`, `features/projects/project-table.tsx` (`toLocaleDateString()` today: server time zone and locale);
  - the overview's stat numbers through `formatNumber`.
- Each server component reads the locale the way task 094's pages already do; client components get it from the provider or as a prop.

## Out of scope
- Time zones (task 041): dates stay in UTC.
- Translating the words around the dates ("Due", "Started"): tasks 097–100.
- Hebrew calendar dates.

## Acceptance criteria
- [ ] In Hebrew a task's due date shows as day.month.year. ("Dates follow the language")
- [ ] Each formatter gives the forms above in both languages, from a `Date` and from a `YYYY-MM-DD` string, and a date near midnight UTC doesn't move a day (`packages/i18n/src/format.test.ts`).
- [ ] `formatDueDate` passes the locale through (`features/tasks/due-dates.test.ts`).
- [ ] No `toLocaleDateString`, `toLocaleString`, `toLocaleTimeString` or `new Intl.DateTimeFormat` / `Intl.NumberFormat` left in `apps/` (`git grep` in the PR; task 133's lint rule may enforce it later).
- [ ] English pages show the same dates as before: every existing scenario passes unchanged.

## Security notes
No data, roles or access change.

## Approach (brief)
- **Red first:** remove `@wip` from "Dates follow the language", add the new step, show the red run; then `format.test.ts` red, then the formatters, then the call sites (one commit).
- Keep `en` output identical to today's so no English scenario changes; the only change in English is that the two project lists format in UTC with `en-US` (they used the server's defaults).
- No ADR: `Intl` with fixed locales and UTC is ADR-0011's plan. `docs/ARCHITECTURE.md`: one line under i18n ("dates and numbers through `@repo/i18n` formatters").
- Reviewers: `reviewer` only.

## Test plan
- **Acceptance:** `language.feature` `@task:136`, reusing `the project has a task {string}`, `the task {string} is due {int} days from today`, `my language cookie is set to {string}` and `I open the {string} task`.
- **New step:** `the task {string} shows the due date {int} days from today written day.month.year`: today + N in UTC, formatted `D.M.YYYY` with two-digit day and month (as `he-IL` prints it), found next to the task's due label.
- **Unit:** `format.test.ts`; `due-dates.test.ts`.

## Open questions
None. Owner accepted ADR-0011's default: "18.11.2026" in tables and fields, the long form in headings.

## Progress log
- 2026-12-14 – Split from task 096 (tech lead).
- 2026-12-14 – Started in lane 2 (`feat/dates-and-numbers-by-language`). Runs alongside 135/136: `app/deleted/page.tsx`, the task page and `task-board.tsx` are touched by both, a line or two apart, so the second to merge rebases.
- 2026-12-14 – Red (spec-writer): `@wip` off "Dates follow the language", new step in `language.steps.ts` (fails: "Dec 21, 2026" instead of "21.12.2026"); `I open the {string} task` now finds my task by title when no earlier step kept its URL. `packages/i18n/src/format.test.ts` red (no `./format`), `due-dates.test.ts` red (`formatDueDate(date, locale, style, today)`).
- 2026-12-14 – Green (implementer): `@repo/i18n` `format.ts` (`formatDay`, `formatDayShort`, `formatDayLong`, `formatDateTime`, `formatNumber`; Hebrew spells out 2-digit day/month and `h23`, English keeps `en-US` `dateStyle`). `formatDueDate(date, locale, style, today)`; the locale reaches every caller (also the visit and reading pages, `visitName`, `readingValueText`, `nextStep`, `listDeleted`) from `pageLocale()` (`features/language/page-locale.ts`) as a `locale` argument or prop. Overview counts through `formatNumber`. The two project lists now print `Nov 18, 2026` in UTC instead of the server's `toLocaleDateString()`. No `toLocale*String` / `Intl.DateTimeFormat` / `Intl.NumberFormat` left in `apps/`. `@task:136` passes locally; the full e2e suite runs on CI (owner decision, 2026-12-14).
- 2026-12-14 – Fix round 1 (implementer): `I open the {string} task` reads the card's link from the board instead of the database and no longer writes `keptUrl`; the date check reuses `daysFromToday` and reads the date next to "Due"; Hebrew assertions for `visitName`, `readingValueText` and `nextStep`; the formatters refuse a date string that isn't `YYYY-MM-DD` or a UTC stamp ending in `Z`; nits; lesson added. `@task:136` and the task-details scenario that uses the step pass; the full suite runs on CI.
- 2026-12-14 – QA PASS (lane 2): @task:136 and the open-task scenario pass, 70/70 English-date regression scenarios, units green, the grep is empty. Merged main (task 135); lint with `repo/logical-css` passes. Full e2e on CI (owner decision). In review.
- 2026-12-14 – Done: PR #167 merged (deploy green on rerun after a preview DB connection cap).

## Parking lot
- `pageLocale()` in `app/layout.tsx` and `features/layout/app-sidebar.tsx` (both still parse `getLocale()` themselves).
- Hebrew stories for `TaskBoard` and `ReportsSection`.
- Move the visit-name formatting out of `listDeleted` into the deleted page, so the query doesn't take a locale.
