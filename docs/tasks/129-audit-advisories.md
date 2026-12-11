# Task 129: Clear the high and critical pnpm audit advisories

- **Status:** done
- **Type:** bug
- **Milestone:** none (security upkeep, alongside M15)
- **Epic:** none
- **Security review:** yes (dependencies)
- **Zone / package:** root `package.json` (`pnpm.overrides`), `next` in `apps/*`, `packages/auth`, `packages/i18n`; `pnpm-lock.yaml`
- **Feature file:** none (no behavior change; the existing suites are the acceptance test)
- **Depends on:** nothing. Unblocks PR #147 (task 128) and the Dependabot PRs, whose required CI `security` job fails. Owner 2026-12-11: "do the security tasks and once complete merge the pending PRs".

## Why
Advisories published after `main`'s last green run (2026-12-06) make `pnpm audit --prod --audit-level=high` fail, so every PR's required `security` check fails and nothing can merge.

## Scope
- `pnpm.overrides`: `cross-spawn@7` → `^7.1.1` (critical + 2 high, via `eslint`), `ws@8` → `8.23.1` (high, via `better-auth` → `vitest` → `jsdom`; pinned below 8.23.2, published inside the 3-day wait, SEC-54), `fast-xml-parser@5` → `^5.12.1` (moderate + low, via `@google-cloud/storage`, the storage runtime path).
- `next` and the zones' `@next/env` `^15.5.0` → `^15.5.29` (three moderate advisories on `next`), resolved 15.5.29.
- Lockfile regenerated with pnpm 10.34.9 so the `libc:` fields stay (73, as on `main`; task 126); 10.18's `--frozen-lockfile` accepts it.

## Out of scope
- The eslint 10 and jsdom 31 majors (Dependabot #141, #142): not needed for the advisories.
- Moderate advisories left in dev-only trees: `vitest`/`@vitest/mocker` through `better-auth`'s optional peer (SEC-43's path), `esbuild` through `drizzle-kit`'s `@esbuild-kit` loader, `minimatch` through `typescript-eslint`. Recorded as SEC-60.

## Acceptance criteria
- [x] `pnpm audit --prod --audit-level=high` exits 0 (only SEC-43's two accepted GHSAs are ignored, as before).
- [x] `pnpm install --frozen-lockfile` with the pinned pnpm 10.18 succeeds; the lockfile keeps 73 `libc:` lines.
- [x] lint, typecheck, unit tests and `pnpm build` pass; the zones build on Next.js 15.5.29.
- [x] CI `verify`, `e2e` and `security` pass (PR #148).

## Progress log
- 2026-12-11 – Done in lane 1: overrides and the `next` bump; audit clean at `high`; lint, typecheck, unit (ui 126, auth 63, dashboard 623) and build pass.
- 2026-12-11 – Security review: no blockers. `ws` pinned to 8.23.1, `@next/env` raised with `next`, SEC-60 text and register counts corrected.
