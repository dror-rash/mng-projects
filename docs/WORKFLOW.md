# Workflow: ticket to merged

## The loop
1. **Plan** – confirm the item exists in `PLAN.md`. Create a task from `templates/task.md` in `docs/tasks/`.
2. **Specify** – write or update the Gherkin in `docs/features/<feature>.feature`. Get it reviewed before coding. Scenarios written ahead of their task are tagged `@wip` so the suite skips them; remove the tag when the task starts (step 3). A scenario that only a production build can run (a form posted without JavaScript: `next dev` answers it with a 500, task 114) is tagged `@build`: local `pnpm test:e2e` against dev servers skips it, CI's e2e job (`start` servers) runs it. To run one locally, build, start the zones (`pnpm --filter @repo/<zone> start`) and run with `CI=1`, or set `E2E_TAGS`.
3. **Red (acceptance)** – generate step definitions, run `pnpm test:e2e`, confirm the new scenario fails for the *right reason*.
4. **Red (unit)** – pick the smallest next behavior, write a failing Vitest/Testing Library test.
5. **Green** – write the minimum code to pass. Nothing more.
6. **Refactor** – clean up with tests green. Extract to `packages/*` only when a second consumer exists.
7. **Repeat 4–6** until the acceptance scenario passes.
8. **Storybook** – add/update stories for any new or changed UI.
9. **Verify** – run the Definition of Done below.
10. **Close** – update task status, tick the milestone in `PLAN.md`, add an ADR if a decision was made.

## Definition of Done
- [ ] Acceptance scenarios for the task pass locally and in CI
- [ ] Unit/component tests added for new logic
- [ ] `pnpm lint` and `pnpm typecheck` clean
- [ ] Storybook stories added/updated; a11y addon shows no new violations
- [ ] No cross-zone imports; boundaries respected
- [ ] Docs updated (`ARCHITECTURE.md`, ADR, feature file) where relevant
- [ ] Security findings fixed, or recorded in `docs/security/register.md` (see `docs/SECURITY.md`); no open P0 gap is made worse
- [ ] No TODOs left without a linked task
- [ ] PR links task + feature file

## Troubleshooting
- Acceptance tests slow or timing out locally after a long session: dev servers grow in memory and Next restarts them mid-run ("approaching the used memory threshold" in the dev log). Stop and restart `pnpm dev`.
- Don't run `pnpm build` while `pnpm dev` is running; both write to each app's `.next` and the dev server breaks.

## Task states
In the task file: `todo` → `in-progress` → `in-review` → `done` (or `blocked` with reason).

Live progress is on the board (`python3 scripts/task.py`, see `AGENT-TEAM.md`): `draft → ready → red → green → review → fix → qa → pr → done`, or `blocked` / `cancelled`. The board changes at every step; the task file only at the four states above.

## Task types
The `tech-lead` sets each task's Type, and `run-task` picks the steps from it:

| Type | Steps |
|---|---|
| `feature` | scenarios red → green → review → fix → qa → PR |
| `bug` | a scenario or unit test that reproduces the bug, red → green → review → fix → qa → PR |
| `refactor` | full suite green with counts → change with no behavior or `.feature` change → review → qa (same counts or more) → PR |
| `infra` | `infra` agent with `terraform plan` output → reviewer ∥ security-reviewer → fix → qa → PR |
| `spike` | time-boxed on a `spike/` branch, no tests → findings as an ADR or `ARCHITECTURE.md` section → never merged |
| `chore` | change → reviewer, plus security-reviewer / access-auditor when the diff touches their paths (tooling, `.claude/`, `scripts/`, `.github/`, dependencies) or the task says Security review: yes → checks → PR |

Tasks written before task 128 have no Type line: read them as `feature`, unless the title says otherwise.

## Layers of testing
| Layer | Tool | Scope | Speed |
|---|---|---|---|
| Acceptance | Playwright + Gherkin | User-visible behavior, through the real app | slow |
| Component | Vitest + Testing Library | A component or hook in isolation | fast |
| Unit | Vitest | Pure logic | fastest |
| Visual/a11y | Storybook | Component states | fast |

Write most tests low, few high. Every acceptance scenario must map to a requirement in the task.
