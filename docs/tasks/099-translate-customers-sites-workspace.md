# Task 099: Translate customers, sites, partners, members, settings and Deleted

- **Status:** done
- **Milestone:** M14 Hebrew and English
- **Zone / package:** `apps/dashboard` (`features/organizations`, `features/sites`, `features/partners`, `features/workspaces`, `features/crews`, `features/deleted`), `e2e`
- **Feature file:** `docs/features/language.feature` (`@task:099`)
- **Depends on:** tasks 094, 135 (logical CSS lint rule) and 136 (dates by language); task 096 (font, `dir="auto"`) can run alongside (split 2026-12-14)

## Why
Customers and sites are the start of every job in the owner's flow.

## Scope
- **Customers:** the table, filters, the customer page with contacts, the primary contact, notes, sub-companies, tags and status labels (Lead ליד, Active פעיל, Past לשעבר), and the new and edit pages.
- **Sites:** the site page, on-site contacts, "Open in maps".
- **Workspace pages:** partners, members and invite links (role labels Admin, Auditor, Worker, Partner), workspace settings, the workspace switcher, crews, the Deleted page.
- **Errors:** the form errors of all of the above.

## Out of scope
Field data (task 100).

## Acceptance criteria
- [ ] In Hebrew the customers page heading is "לקוחות" and the status filter links are "כל הסטטוסים, ליד, פעיל, לשעבר". ("Customers in Hebrew")
- [ ] In Hebrew an invalid customer email shows "יש להזין כתובת אימייל תקינה". ("A customer form error in Hebrew")
- [ ] Every existing scenario passes unchanged in English.

## Security notes
Text only; invite links and role changes keep their server checks unchanged. Role labels are display only: the stored roles and their parsing don't change. No security-sensitive paths.

## Approach (brief)
As task 098, one feature folder at a time.

## Test plan
- **Acceptance:** `language.feature` `@task:099`.
- **Unit:** organization status and kind helpers, role labels; parity.

## Open questions
1. **Hebrew role names:** Admin מנהל, Auditor מבקר, Worker עובד שטח, Partner שותף. *Default:* these. The owner reviews the wording later (2026-12-17).

## Progress log
- 2026-11-11 – Drafted with `language.feature` (`@wip`).
- 2026-12-17 – Owner approved the status-filter rewrite of "Customers in Hebrew" (links, not a select); role names keep the default, owner reviews wording later.
- 2026-12-17 – Started in lane 3 (branch `feat/translate-customers-sites-workspace`); planner READY.
- 2026-12-17 – Spec-writer: removed `@wip` from the two `@task:099` scenarios; `createCustomer` and "I open the edit page of the customer" now find fields by name and the edit page by URL, so they work in Hebrew. Red: Hebrew heading "לקוחות" and label "אימייל" not found.
- 2026-12-17 – Implementer: green in lane 3. Customers (table, filters, page, contacts, primary contact, notes, sub-companies, new/edit/delete, not-found), sites (page, on-site contacts, Open in maps, project's Site section, forms), partners, members and invite links (role labels מנהל/מבקר/עובד שטח/שותף, display only), workspace settings, the switcher (page and sidebar), crews and Deleted come from the catalogue; their parsers and actions return message keys (098's helpers copied byte-for-byte). Left English: the customer page's open-task status badge (task 098's `taskStatus`) and thrown not-found/in-use errors. `@task:099` 2/2; English batches all green (load timeouts rerun with `--workers=1`).
- 2026-12-17 – Review: access audit PASS; reviewer approved after one fix round (breadcrumb wording, `<bdi>` in delete messages, unknown-role option, Hebrew wording, `roleChoiceText`). Merged `origin/main` (097; sidebar labels kept both). QA PASS: `@task:099` 2/2, English batches 191/191 (23 load timeouts passed on serial rerun), lint, typecheck, unit (jsdom files left to CI), Storybook builds.
- 2026-12-17 – Done: PR #181 merged (verify, e2e, db, security green).

## Parking lot
