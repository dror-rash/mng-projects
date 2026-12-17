# Task 098: Translate the overview, projects and tasks

- **Status:** done
- **Milestone:** M14 Hebrew and English
- **Zone / package:** `apps/dashboard` (`features/projects`, `features/tasks`, `features/forms`, `features/language`, the home page, All projects, project, task and My tasks pages), `e2e` (one step). The menu, navigation and workspace header parts first planned here were left to task 097.
- **Feature file:** `docs/features/language.feature` (`@task:098`)
- **Depends on:** tasks 094, 135 (logical CSS lint rule) and 136 (dates by language); task 096 (font, `dir="auto"`) can run alongside (split 2026-12-14)

## Why
The overview, the projects table and the task board are where people spend their day.

## Scope
- **Overview:** stats, charts and their tooltips, "Recently started", "Activity this week", overdue and due-this-week.
- **All projects:** the table, filters, sort labels, tiles, the new and edit project pages, cancel, copy and delete.
- **Project page:** everything except the field-data sections (task 100); the task board and the task page; My tasks.
- **Value sets:**
  - task status, priority, project status and lifecycle labels move to the catalogue;
  - their helpers return keys (ADR-0011), and the unit tests change to keys.
- **Errors:** project and task form errors ("Project name is required", "Task title is required" and the rest).

## Out of scope
- Customers, sites, partners, members, settings, Deleted (task 099).
- Visits, photos, readings, reports, reading forms (task 100).

## Acceptance criteria
- [ ] In Hebrew the overview heading is "סקירה" and the task board columns are "לביצוע", "בתהליך", "הושלם". ("The overview and a project's board in Hebrew")
- [ ] In Hebrew an empty project name shows "יש להזין שם לפרויקט". ("A project form error in Hebrew")
- [ ] Every existing scenario passes unchanged in English.

## Security notes
Text only; no data, roles or queries change. Value-set parsing must stay the same: only the labels move. No security-sensitive paths.

## Approach (brief)
One feature folder at a time, keeping each commit green. The value-set helpers change first, with unit tests on keys.

## Test plan
- **Acceptance:** `language.feature` `@task:098`.
- **Unit:** value-set helpers; parity.
- **Storybook:** existing stories render with the Hebrew catalogue.

## Open questions
1. **Hebrew wording** for statuses and priorities. *Default:* "לביצוע / בתהליך / הושלם", "נמוכה / בינונית / גבוהה", reviewed by the owner.

## Progress log
- 2026-11-11 – Drafted with `language.feature` (`@wip`).
- 2026-12-17 – Started in lane 2 (branch `feat/translate-overview-projects-tasks`); planner READY.
- 2026-12-17 – Spec-writer: "The overview and a project's board in Hebrew" un-`@wip`ed and red. Project/task form steps (`createProject`, the edit-page step, "the project has a task") now find fields by name, not English label. "A project form error in Hebrew" kept `@wip`: it fills the name with "" and the field is `required`, so the browser blocks the submit; back to the planner (English scenarios use "   ").

- 2026-12-17 – Implementer: value sets and project/task form errors as keys; the overview, All projects (table, filters, sort, tiles), new/edit/copy/delete, the project page's header, the task board, the task page and My tasks from the catalogue, one namespace per screen. Form errors can carry `errorValues` for placeholders. The shared "actions return message keys" pattern is in ARCHITECTURE.md (Languages). The task 136 due-date step finds the date by `datetime`, not the English "Due". `@task:098` green.

- 2026-12-17 – Review fixes: a missing error key or `ClientMessages` namespace is reported in development (`translateError`, `pickNamespaces`); Hebrew wording for the assignee label, move buttons, due this week, tile counts and the copy note. `errorValues` has no caller yet: its first is task 099 ("Delete its sub-companies first: {names}").
- 2026-12-17 – Done: PR #180 merged (verify, e2e, db, security green) after merging main (097, 099): the customer page's task badge uses the translated status; ProjectList uses useTranslations (not async).

## Parking lot
- `changeStageAction` (stage bar, "Move to") still answers "Choose a stage" in English (only for a tampered post), and its "N items are still open… Move anyway?" question is translated on the server. Move both to message keys (`useErrorText` in `StageBar` / `MoveToNextStage` under `ClientMessages`) when their jsdom tests can be run.
- The overview chart's tooltip ("To do: 3 (50%)") writes its number and percent in `packages/ui` without the page's number format.
