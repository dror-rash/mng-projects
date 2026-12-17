# Task 138: Faster CI

- **Status:** done
- **Type:** infra
- **Milestone:** none (tooling upkeep)
- **Epic:** none
- **Security review:** yes (`.github/`)
- **Zone / package:** `.github/workflows/ci.yml`, `e2e/playwright.config.ts`, `e2e/package.json` (scripts only), `infra/scripts/test-workflows.sh`, `docs/SECURITY.md` (CI checks table, if job names change). Commit type `ci:`.
- **Feature file:** none (no product behavior change; the existing suites are the acceptance test)
- **Depends on:** nothing. Owner 2026-12-16: "CI is taking too long" → "yes create the task and run it".

## Why
A PR waits 13–19 minutes for CI (PR #170: `verify` 4.2 min, then `e2e` 13.2 min, serial). A docs-only PR (#171) waited 14 minutes. Measured on PR #170's run:
- the Playwright suite: 414 tests on 2 workers, 8.9 min;
- `e2e` waits for `verify` (`needs: verify`): 4.2 min;
- `pnpm build` in `e2e`, nothing cached: 2.0 min;
- verify's script tests: `scripts/test-setup.sh` 66 s, `infra/scripts/test-workflows.sh` 47 s, `scripts/test-hooks.sh` 28 s;
- database/infra tests inside `e2e` (`test-preview-migrate.sh` 38 s, the `test:db` steps, storage): ~1.5 min.

## Approach
1. **Shard the Playwright suite** over 4 matrix jobs (`playwright test --shard=i/4`). Each shard keeps everything the current `e2e` job's Playwright run needs: the Postgres 16.15 service, the env block, install, the Playwright browser, `pnpm build`, `pnpm db:migrate`, and the fake-gcs-server container with the same `-cors-headers`. Name the shards so no check name is or starts with `e2e` (e.g. `playwright (1/4)`). On CI the reporter becomes `blob` (plus `github`). Then one `e2e` gate job needs the shards and `db`, runs even when they fail, are cancelled or are skipped (`if: always()`), merges the blob reports (`playwright merge-reports`) into the HTML report artifact, and fails unless every needed job succeeded (skipped is fine only on a docs-only PR). `e2e` stays the check our merge rule reads.
2. **Drop `needs: verify`** from the e2e path: verify, the e2e shards, the database job and security run in parallel.
3. **Cache** with `actions/cache` (pinned by SHA like the other actions): Next's build cache (`apps/*/.next/cache`) and turbo's local cache (`.turbo`), keyed on the lockfile and the source hash with a restore-key fallback; the Playwright browser (`~/.cache/ms-playwright`, keyed on the Playwright version; `install-deps` still runs on a hit). Turbo uses a local cache dir only: no remote cache, no token.
4. **A `db` job** in parallel for the database, storage and deploy-script tests now in `e2e` (`@repo/db test:db`, `@repo/auth test:db`, the `infra/scripts/*.test.mjs`, `test-preview-migrate.sh`, storage, `@repo/dashboard test:db`), with its own Postgres service and fake-gcs-server. `e2e` (the gate) also needs `db`, so it still covers them.
5. **Script tests only when their inputs change:** verify's `scripts/test-setup.sh`, `scripts/test-hooks.sh`, `infra/scripts/test-environment.sh`, `test-deploy-service.sh`, `test-workflows.sh` and `test-monitoring.sh` run when the PR touches `scripts/`, `infra/`, `.github/`, `.claude/`, `docker-compose.yml`, `package.json`, `Dockerfile`, `.dockerignore`, `.nvmrc`, `.env.example`, `.gitignore`, `packages/storage/` or `e2e/playwright.config.ts` (`test-secret-scan.sh` stays in `security`, unchanged) (a `dorny/paths-filter`-style step, or a `git diff --name-only` step against the base: prefer the git step, no new third-party action). Always run on pushes to `main`.
6. **Docs-only PRs skip the heavy jobs:** when every changed file is under `docs/` but not `docs/features/` (feature files are e2e inputs), the shards and `db` are skipped and the `e2e` gate reports success; in `verify` only checkout and the change detection run (install, lint, typecheck, unit tests, Storybook build and script tests are skipped: no test reads `docs/` outside `docs/features/`). `security` always runs. The docs-only skip applies to pull requests only; pushes to `main` always run everything. The change detection needs the base commit in the clone (fetch-depth or a fetch of the base sha).

## Out of scope
- A larger (paid) runner; turbo remote cache; changes to `deploy.yml` (its Docker builds already use the GHA cache; it runs alongside CI and isn't the long pole).
- Changing which tests run: every test that runs today still runs on every code PR.

## Acceptance criteria
- [ ] On a code PR, every step that runs today still runs (shards cover all 414+ scenarios exactly once: the merged report's count equals a non-sharded `--list` count).
- [ ] A failing scenario in any shard, or a failing `db` step, makes the `e2e` check fail.
- [ ] `verify` and `e2e` report under the same names; `security` is unchanged.
- [ ] A docs-only PR (task file / PLAN only) finishes in under 3 minutes with `verify`, `e2e`, `security` green; a PR touching `docs/features/` runs the full e2e.
- [ ] A PR not touching any of Step 5's paths skips the script tests; one touching them runs them; pushes to `main` always run them.
- [ ] Wall time for a code PR from push to the last required check is under 9 minutes on a warm cache (report cold and warm times in the PR).
- [ ] `infra/scripts/test-workflows.sh` passes with the new jobs and the cache action (its existing SHA-pin, `persist-credentials: false` and no-`continue-on-error` checks cover them). It gains one check, with a probe, that the `e2e` gate job runs even when a needed job fails, is cancelled or is skipped, and fails unless every needed job succeeded (skipped is fine only on a docs-only PR).
- [ ] `bash scripts/test-hooks.sh` passes.

## Progress log
- 2026-12-16 – Planner: READY after five text corrections (applied). Started in lane 1.
- 2026-12-16 – infra: all six steps in `ci.yml` (jobs `changes`, `verify`, `playwright (1/4..4/4)`, `db`, `e2e` gate), blob reporter on sharded CI runs, `infra/scripts/ci-changes.sh` and `ci-e2e-gate.sh`, one new `test-workflows.sh` check with probes (157 pass), `test-hooks.sh` 375 pass, lint and typecheck pass. Shard lists 104+104+103+103 = 414 = the unsharded `--list` (CI tags), identical sets. Change detection is a `changes` job for the shards/db/gate; `verify` runs the same script itself, so it never waits. Cache hits, timings and the docs-only path are left to the PR's CI.
- 2026-12-16 – infra, fix round 1: build cache is `apps/*/.next/cache` only (`.turbo` grew without bound), blob uploads `overwrite: true`, shard divisor `strategy.job-total`, `blob-report` ignored, ARCHITECTURE's rls-pins line names the `db` job. `test-workflows.sh` gains checks with probes for `ci-changes.sh` (temp repositories), the gate's `DOCS_ONLY` and `needs:`-derived arguments, verify's docs-only skips and the shard matrix: 180 pass. `test-hooks.sh` 375 pass, lint and typecheck pass, shard lists still 104+104+103+103 = 414, identical sets.
- 2026-12-16 – Reviews: reviewer no blockers (3 should-fix), security no Critical/High/Medium (2 Low); all fixed in round 1. QA PASS: test-workflows 180/0, test-hooks 375/0, environment 53, deploy-service 14, monitoring 193, setup 470; lint, typecheck, build; shards 104+104+103+103 = 414, identical to the unsharded list; gate exit codes as specified. Timings, cache hits and the docs-only path are proven on the PR's CI. In review.
- 2026-12-17 – Done: PR #176 merged. Cold run: about 6 min wall time (shards 4m49s–5m26s, verify 4m20s in parallel, db 1m38s, gate 15s; 414 passed), down from about 17 min. Attempts 1–2 failed on a Docker Hub outage (429 / authentication required), as did the Dependabot PRs on the old CI.

## Parking lot
- Turbo's cache for verify's lint/typecheck/test (only the build is cached here).
- Pull `postgres` and `fake-gcs-server` from a mirror without Docker Hub's anonymous rate limit (e.g. `public.ecr.aws/docker/library/postgres:16.15`): a CI run now pulls Postgres 5 times, and the 2026-12-16 Docker Hub outage blocked every run.
