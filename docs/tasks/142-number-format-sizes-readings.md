# Task 142: Locale number format for file sizes and readings

- **Status:** in-progress
- **Type:** feature
- **Milestone:** M14 Hebrew and English
- **Epic:** none
- **Security review:** no
- **Zone / package:** `apps/dashboard` (`features/attachments/format-size.ts` and its callers `attachments-section.tsx`, `reports-section.tsx`; `features/readings/reading-values.ts` and the reading page), possibly `packages/i18n` (`format.ts`), `e2e`
- **Feature file:** `docs/features/language.feature` (`@task:142`, one new scenario)
- **Depends on:** task 136 (done; `formatNumber` in `@repo/i18n`), task 100 (done; the parking-lot line this task picks up).

Live progress (lane, step, blockers) is on the board: `python3 scripts/task.py show 142`.

From task 100's Parking lot (2026-12-17): "File sizes (`formatSize`: "1.5 MB") and reading numbers ("230 V") are not yet formatted through `formatNumber`; units stay Latin in Hebrew."

## Why
Every other number on a Hebrew page goes through `@repo/i18n` (task 136), but a file's size and a number reading are still printed with `toFixed` / `String(value)`: no grouping ("12345 V"), and nothing that follows the page language.

## Scope
- **File sizes:** `formatSize(bytes)` takes the `Locale` and formats its number through `@repo/i18n` (keeping today's B / KB / MB steps and one decimal for MB). Its callers (`attachments-section.tsx`, `reports-section.tsx`) pass the page locale (task 136's `pageLocale()` or the provider).
- **Readings:** `readingValueShown` formats a number value through `formatNumber` (the locale it already takes), then the unit as the admin typed it. A reading is never rounded: every digit stored is shown. Note: `formatNumber` as task 136 left it (`Intl.NumberFormat` defaults) rounds to 3 decimals (0.12345678 shows "0.123"), so readings need a path that keeps every decimal.
- **Units:** the tech-lead decides whether byte units are translated in Hebrew (`Intl.NumberFormat` `style: "unit"`, or catalogue keys) or stay Latin; reading units are admin-typed text and stay as typed (ADR-0011, task 100). The decision and the exact Hebrew output go in Open questions for the owner's wording review (not a gate).
- **Direction:** in a Hebrew page "1.2 MB" and "230 V" must read number-then-unit as in English (not reordered by the bidi algorithm). Today the value inherits the page's right-to-left direction, so a Hebrew page shows "230 V" as "V 230".

## Out of scope
- Translating admin-typed units ("V", "A").
- Number inputs on the reading form (what people type).
- Other numbers already through `formatNumber` (overview).

## Acceptance criteria
- [ ] In Hebrew, a number reading shows grouped by the language ("12,345 V" for 12345), with its unit as typed. → scenario "Reading numbers follow the language"
- [ ] In Hebrew, a reading's value (and a file size) reads number-then-unit, left to right. → same scenario (reading); file size: component test of `attachments-section` / `reports-section`
- [ ] `formatSize` gives the B / KB / MB forms in both languages; `readingValueShown` formats numbers by locale without rounding (e.g. 0.12345678 shows every digit). → unit tests `format-size.test.ts`, `reading-values.test.ts`
- [ ] English pages show the same sizes and readings as before, except grouping of values of 1,000 or more; every existing scenario passes unchanged (readings.feature's "230 V"). → full e2e suite on CI
- [ ] No `toFixed` / `String(number)` left for shown sizes or readings. → review

A file size has no Hebrew scenario: B and KB stay under 1,000 and MB under 50, so with Latin units a Hebrew page prints the same digits as today; the unit tests carry it. If the tech-lead translates byte units, a scenario can be added then.

## Security notes
No data, roles or access change. Display only; the diff touches none of the security-sensitive paths in `docs/SECURITY.md`.

## Approach (brief)
To be filled in by the tech-lead.

## Test plan
- Acceptance: `language.feature` "Reading numbers follow the language" (`@task:142`).
- Unit/component: `format-size.test.ts` (both locales, each step, the 1,024 boundaries), `reading-values.test.ts` (grouping, no rounding, unit as typed, no unit), the sections' direction of the size. Rest by the tech-lead / spec-writer.
- Storybook: `attachments-section` / `reports-section` stories if their props change.

## Open questions
None blocking. Owner wording review (not a gate): byte units in Hebrew (see Approach once decided).

## Progress log
- 2026-12-18 – Drafted from task 100's parking lot; started in lane 3 (branch `feat/number-format-sizes-readings`).
- 2026-12-18 – Planner: criteria mapped; one `@wip` scenario added to `language.feature` (new step: a value reads left to right); READY.

## Parking lot
