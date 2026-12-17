# Task 140: Clear the critical vite advisory (GHSA-p4f5-76q4-ffq7)

- **Status:** in review
- **Type:** bug
- **Milestone:** none (security upkeep)
- **Epic:** none
- **Security review:** yes (dependencies)
- **Zone / package:** root `package.json` (`pnpm.overrides`); `pnpm-lock.yaml`
- **Feature file:** none (no behavior change; the existing suites are the acceptance test)
- **Depends on:** nothing. Unblocks PR #168 (task 141), PR #172 (task 137) and every other PR, whose required CI `security` job fails.

## Why
GHSA-p4f5-76q4-ffq7 (critical, vite >=7.0.0 <7.3.8: a network-exposed dev server permits remote code execution) was
published 2026-12-16. `pnpm audit --prod --audit-level=high` finds it through `better-auth`'s optional `vitest` peer
(`packages/auth > better-auth > vitest > vite`, SEC-43's path), so CI `security` fails on `main` and on every PR. No
deployed zone runs vite; it is a dev and test tool.

## Scope
- `pnpm.overrides`: `vite@7` → `^7.3.8` (resolves 7.3.8, published 2026-11-09, outside the 3-day wait, SEC-54).
- Lockfile regenerated with pnpm 10.34.9 so the 73 `libc:` fields stay (task 126, as task 129).

## Out of scope
- vitest 4 (Dependabot #164) and storybook 11 (#163).

## Acceptance criteria
- [x] `pnpm audit --prod --audit-level=high` exits 0 (only SEC-43's two accepted GHSAs are ignored, as before).
- [x] `pnpm install --frozen-lockfile` with the pinned pnpm 10.18 succeeds; the lockfile keeps 73 `libc:` lines.
- [x] lint, typecheck, unit tests and `pnpm build` pass.
- [ ] CI `verify`, `e2e` and `security` pass.

## Progress log
- 2026-12-16 – Override and lockfile; `vite@7.3.8` integrity matches the npm registry; audit clean at `high`; lint,
  typecheck, unit tests and build pass on Node 22.
