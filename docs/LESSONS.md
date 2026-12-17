# Lessons

The orchestrator adds a line when a review, QA or security finding is a *kind* of mistake that could happen again. When the same kind shows up twice, the tech-lead turns it into a rule (CLAUDE.md, an agent's conventions, or a guard rule) and marks the line `→ rule: <where>`.

| Date | Task | Found by | Kind of mistake | Rule |
|---|---|---|---|---|
| 2026-12-11 | 130 | CI (#142, jsdom 31) | Screen-reader text that relies on a space *inside* an inline `sr-only` span (`Remove<span className="sr-only"> {name}</span>`): the accessible name loses the space where spans are inline. Put the space before the span. | |
| 2026-12-13 | 132 | Owner (sign-up on production) | A Cloud Run service answers on two run.app URLs; auth trusted only the one in `status.url`, so the other loaded pages but refused every form post. Check sign-in on each URL a service exposes. | |
| 2026-12-13 | 095 | Review | Tests the implementer adds beyond the spec-writer's red set (helper DB tests, component and plugin unit tests) were committed together with their code, with no red run first, so nothing shows they could fail. Commit them red first as a separate `test:` commit, then the code in a `feat:`/`fix:` commit. | |
| 2026-12-14 | 136 | Review | A function gained a required parameter (`locale` on `visitName`, `readingValueText`, `nextStep`) and its existing tests were only updated to pass the old default (`"en"`), so nothing showed the parameter was used: dropping it again would have gone unnoticed. When a parameter is added, the existing tests must also cover a non-default value. | |
| 2026-12-17 | 097 | reviewer | A plain unit test (run by CI `verify`, which has no `DATABASE_URL`) built something that reads the database config eagerly (`authOptions()` → `getPoolDb()`), so it passed locally with `.env` and would fail in CI. Stub the env (`vi.stubEnv`) or mock `@repo/db` in unit tests; anything needing a database goes in `*.db.test.ts`. | |
| 2026-12-17 | 099 | reviewer | A name or list of names put into a translated sentence with plain `t()` (`inUse {projects}`), with no `<bdi>`: a Latin or mixed-direction name scrambles the Hebrew sentence. Use `t.rich` with `<bdi>` for any `{name}` inside a sentence. | |
| 2026-12-17 | 099 | reviewer | Parallel lanes that change a shared shape (098 renames `TASK_STATUSES[].label` to `labelKey`) break a use the other lane adds without any git conflict; only typecheck after merging main catches it. Run typecheck after every merge of `origin/main`, and grep the other lane's renamed fields. | |
