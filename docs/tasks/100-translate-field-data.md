# Task 100: Translate visits, photos and files, reading forms, readings and reports

- **Status:** done
- **Milestone:** M14 Hebrew and English
- **Zone / package:** `apps/dashboard` (`features/visits`, `features/attachments`, `features/reading-forms`, `features/readings`), `e2e`
- **Feature file:** `docs/features/language.feature` (`@task:100`)
- **Depends on:** tasks 094, 135 (logical CSS lint rule) and 136 (dates by language); task 096 (font, `dir="auto"`) can run alongside (split 2026-12-14)

## Why
Technicians record visits, photos and readings in the field; most of them will use Hebrew.

## Scope
- **Visits:** the visit pages and sections, who was there, and the errors ("A visit can't be in the future", "Choose who was there").
- **Photos, files and reports:** uploads, limits and their messages ("Reports must be PDF, Word, Excel, CSV, text or images", "Reports can be up to 50 MB").
- **Reading forms:** the builder, field types (Number, Text, Yes/no, Choice, Date), the Draft / Published / Archived labels.
- **Readings:** filling a reading, its values (Yes/no in the user's language), the reading page.
- **What isn't translated:** form and field labels that admins type stay as typed (ADR-0011), with `dir="auto"`.

## Out of scope
- Offline capture (062–063).
- The generated PDF report (065).

## Acceptance criteria
- [ ] In Hebrew the project page's "ביצוע" tab shows the heading "ביקורים" and the link "תיעוד ביקור"; on the visit form "תאריך הביקור" set 3 days ahead and "שמירת ביקור" show "ביקור לא יכול להיות בעתיד". ("Visits in Hebrew")
- [ ] In Hebrew the form builder's own labels are translated (the "שדות" heading) while an admin-typed form name ("Panel check") and field label ("Voltage") show as typed. ("What people type stays as typed")
- [ ] Every existing scenario passes unchanged in English.

## Security notes
Text only. Upload limits and type checks keep their server checks; only the messages move. Touches upload code (`startUploadAction` messages), so the `security-reviewer` runs (upload paths in `docs/SECURITY.md`).

## Approach (brief)
As task 098. The attachment-limit messages become keys, with their unit tests.

**E2E (for the step writers).** In both scenarios the language cookie is set after the setup Givens, as in the `@task:136` scenario, so the setup steps keep running in English. `fieldsOf` in `e2e/steps/form-templates.steps.ts` finds the region "Fields" by its English name; it must also accept the Hebrew "שדות", the way `sectionsNav` in `e2e/steps/project-tabs.steps.ts:12` does (`/^(Fields|שדות)$/`). Server-action errors (e.g. "ביקור לא יכול להיות בעתיד") come back as catalogue keys, never English, the convention from tasks 097/098.

## Test plan
- **Acceptance:** `language.feature` `@task:100`.
- **Unit:** attachment limits, form status and field-type helpers, reading values (yes/no); parity.

## Open questions
1. ~~**Hebrew wording:** "ביקורים", "תיעוד ביקור", "קריאות" for readings, "דוחות".~~ **Decided 2026-12-17 (owner):** these, plus "תאריך הביקור" (Visited on), "שמירת ביקור" (Save visit) and "שדות" (Fields). The cookie moves after the setup Givens, the "ביקורים" check uses the existing heading step, and the typed-text scenario gets a translated-label check so it fails first on main.

## Progress log
- 2026-11-11 – Drafted with `language.feature` (`@wip`).
- 2026-12-17 – Started in lane 1 (branch `feat/translate-field-data`). Owner answered the planner's NOT READY questions: move the language cookie after setup, use the heading step for "ביקורים", accept "תאריך הביקור" / "שמירת ביקור", add a translated-label check to the typed-text scenario.
- 2026-12-17 – Planner: scenarios and acceptance criteria updated to the owner's answers (cookie after setup, heading "ביקורים", heading "שדות" in the typed-text scenario); open question 1 closed; step-writer note on `fieldsOf` added to Approach.
- 2026-12-17 – Spec-writer: `@wip` off both `@task:100` scenarios; `fieldsOf` accepts the Hebrew region "שדות". Red: "Visits in Hebrew" fails at the heading "ביקורים", "What people type stays as typed" at the heading "שדות" (both not found). `@task:060` stays green (12 passed).
- 2026-12-17 – Implementer: visits, photos/files/reports, reading forms and readings from the catalogue (namespaces `visits`, `visitForm`, `attachments`, `formStatus`, `fieldType`, `readingForms`, `readings`, `readingForm`). Parsers, actions and upload refusals return message keys (values for placeholders: the field's label as typed, `max`); the server's upload checks are unchanged. Value sets carry `labelKey` (`formStatusLabelKey`, `fieldTypeLabelKey`, `uploadLabelKey`, `YES_NO`), `readingValueShown` returns `{ text } | { key }`, `visitName` takes the `visits` translator (the Deleted page passes it). Admin-typed labels, units and options keep `dir="auto"`. `@task:100` green.
- 2026-12-17 – Fix round 1 (review): the confirm's refusals move to `storedUploadRefusal` in `attachment-limits.ts`, covered by the catalogue test, with exact keys asserted in `actions.test.ts` (a content-type mismatch case added); Hebrew plain-text messages isolate typed values (labels, file names) with U+2068…U+2069 (`typed-values.test.ts`); stories and tests feed keys; SEC-64 and two lessons recorded.
- 2026-12-17 – Review: no blockers; fix round 1 (refusal keys tested, Hebrew isolates, SEC-64); QA PASS; merged origin/main (task 099); DoD done, full e2e on CI. In review.
- 2026-12-17 – Done: PR #183 merged (verify, e2e, db, security green).

## Parking lot
- File sizes (`formatSize`: "1.5 MB") and reading numbers ("230 V") are not yet formatted through `formatNumber`; units stay Latin in Hebrew.
