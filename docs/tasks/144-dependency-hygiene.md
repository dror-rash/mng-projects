# Task 144: Dependency hygiene: close SEC-43, next-intl overrides (SEC-50), Dependabot ignores @next/env majors

- **Status:** in-progress
- **Type:** chore
- **Milestone:** none (security upkeep)
- **Epic:** none
- **Security review:** yes (dependencies, `.github/`)
- **Zone / package:** root `package.json` (`pnpm.auditConfig`, `pnpm.overrides`), `pnpm-lock.yaml`, `.github/dependabot.yml`, `docs/security/register.md`. Commit type `chore:`.
- **Feature file:** none (no behavior change; the existing suites are the acceptance test)
- **Depends on:** vitest 4 (Dependabot PR #164, merged), next-intl 4.17.2 (Dependabot PR #174, merged). Owner 2026-12-18: round of tasks 142–146.

## Why
- **SEC-43:** vitest 4 is merged and every package is on `vitest ^4.1.12`; vitest 4 no longer uses `tinypool`, so the two accepted Critical advisories (GHSA-5gmw-xhrv-c9v3, GHSA-85c8-ppgw-ccpr) should be gone, and their entries in `pnpm.auditConfig.ignoreGhsas` would then only hide a future reappearance.
- **SEC-60:** its vitest part should clear with the same upgrade (it named `packages/config` too).
- **SEC-50:** `next-intl` is 4.17.2, but the overrides `next-intl>use-intl`, `next-intl>icu-minify` and `use-intl>icu-minify` still pin 4.14.9, so the app runs next-intl 4.17.2 on use-intl 4.14.9, the drift SEC-50 warned of. next-intl 4.17.2 no longer depends on `icu-minify` but on `@eloqnt/icu-minify` (4.16.1 in the lockfile), which no override covers; `next-intl>icu-minify` is dead, and `icu-minify` 4.14.9 now comes in only through the pinned `use-intl`. The overrides were added (commit eb81d53, task 094) only to keep the family out of the 3-day release window, not for a compatibility reason.
- **Dependabot:** `@next/env` must move with `next` (on 15); Dependabot PR #162 proposes a major `@next/env` bump on its own.

## Approach
1. Confirm with `pnpm why -r tinypool` and `pnpm audit --prod` that neither GHSA applies; remove both from `ignoreGhsas` (drop `auditConfig` if it ends up empty). Close SEC-43 (`fixed (PR #n)`). Check every package's vitest is ≥4.1.12 (lockfile, not only ranges) and update SEC-60: the vitest part cleared; what is left stays open.
2. The overrides' reason (the 3-day wait at task 094) is gone: drop them, unless that would newly resolve a version inside SEC-54's 3-day wait, in which case pin to next-intl's own version instead. Make sure the result covers `@eloqnt/icu-minify` (next-intl 4.17.2's dependency) and whatever `use-intl` 4.17.x depends on. Close SEC-50, or update it with what remains.
3. `.github/dependabot.yml`: ignore semver-major updates of `@next/env` (with a comment: it moves with `next`).
4. Regenerate the lockfile with the repo's pnpm so the `libc:` fields stay (task 126/129/140); respect SEC-54's 3-day wait for any version newly resolved.
5. Recount the register's summary counts from the rows and add a dated change-log line, as earlier entries do.
6. After the PR merges: close Dependabot PR #162 with a comment pointing at the new rule.

## Out of scope
- Storybook 11 (task 145, Dependabot #163).
- SEC-60's esbuild (drizzle-kit) and minimatch (typescript-eslint) parts; any new moderate advisory beyond noting it in the register.
- The `vite@7` → `^7.3.8` override (task 140): vitest 4.1.12 still resolves vite 7.3.8, so it stays.
- SEC-49 (next-intl's native build dependencies).

## Acceptance criteria
- [ ] `pnpm why -r tinypool` finds nothing (or only versions ≥2.1.2), and `pnpm audit --prod --audit-level=high` exits 0 with `ignoreGhsas` no longer listing GHSA-5gmw-xhrv-c9v3 or GHSA-85c8-ppgw-ccpr.
- [ ] Every installed `vitest` is ≥4.1.12; SEC-43 is `fixed`, SEC-60 updated.
- [ ] `use-intl`, `@eloqnt/icu-minify` and (if still present) `icu-minify` resolve to versions consistent with next-intl 4.17.2 (one version of each in the lockfile); the decision and its reason are recorded in SEC-50.
- [ ] `.github/dependabot.yml` ignores `@next/env` semver-major updates; `infra/scripts/test-workflows.sh` passes.
- [ ] `pnpm install --frozen-lockfile` succeeds; lint, typecheck, unit tests and `pnpm build` pass; `docs/features/language.feature` passes locally in small batches (the full suite is CI `e2e`).
- [ ] The register's counts match its rows; a change-log line is added.
- [ ] CI `verify`, `e2e` and `security` pass.
- [ ] Dependabot PR #162 is closed with a comment pointing at the new rule (after merge; done by the orchestrator).

## Security notes
No data or roles touched. The diff touches dependencies and `.github/` (security-sensitive paths in `docs/SECURITY.md`), so the `security-reviewer` runs. Register: closes SEC-43, closes or updates SEC-50, updates SEC-60.

## Test plan
- Acceptance: no new scenarios; the existing suites (unit, `language.feature` locally, full CI `e2e`) plus `pnpm audit` and `infra/scripts/test-workflows.sh`.

## Progress log
- 2026-12-18 – Planner: READY after text corrections (applied). Started in lane 1.

## Parking lot
