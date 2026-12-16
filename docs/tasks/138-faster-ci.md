# Task 138: Faster CI

- **Status:** todo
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
1. **Shard the Playwright suite** over 4 matrix jobs (`playwright test --shard=i/4`, blob reporter on CI), then one `e2e` job that needs the shards, merges the blob reports (`playwright merge-reports`) into the HTML report artifact, and fails if any shard failed. The check named `e2e` stays the one our merge rule reads.
2. **Drop `needs: verify`** from the e2e path: verify, the e2e shards, the database job and security run in parallel.
3. **Cache** with `actions/cache` (pinned by SHA like the other actions): Next's build cache (`apps/*/.next/cache`) and turbo's local cache (`.turbo`), keyed on the lockfile and the source hash with a restore-key fallback; the Playwright browser (`~/.cache/ms-playwright`, keyed on the Playwright version; `install-deps` still runs on a hit). Turbo uses a local cache dir only: no remote cache, no token.
4. **A `db` job** in parallel for the database, storage and deploy-script tests now in `e2e` (`@repo/db test:db`, `@repo/auth test:db`, the `infra/scripts/*.test.mjs`, `test-preview-migrate.sh`, storage, `@repo/dashboard test:db`), with its own Postgres service and fake-gcs-server. `e2e` (the gate) also needs `db`, so it still covers them.
5. **Script tests only when their inputs change:** `test-setup.sh`, `test-workflows.sh`, `test-hooks.sh`, and the `infra/scripts/test-*.sh` in verify run when the PR touches `scripts/`, `infra/`, `.github/`, `.claude/`, `docker-compose.yml` or `package.json` (a `dorny/paths-filter`-style step, or a `git diff --name-only` step against the base: prefer the git step, no new third-party action). Always run on pushes to `main`.
6. **Docs-only PRs skip the heavy jobs:** when every changed file is under `docs/` but not `docs/features/` (feature files are e2e inputs), the shards, `db` and Storybook build are skipped, and the `e2e` gate job reports success. `security` always runs.

## Out of scope
- A larger (paid) runner; turbo remote cache; changes to `deploy.yml` (its Docker builds already use the GHA cache; it runs alongside CI and isn't the long pole).
- Changing which tests run: every test that runs today still runs on every code PR.

## Acceptance criteria
- [ ] On a code PR, every step that runs today still runs (shards cover all 414+ scenarios exactly once: the merged report's count equals a non-sharded `--list` count).
- [ ] A failing scenario in any shard, or a failing `db` step, makes the `e2e` check fail.
- [ ] `verify` and `e2e` report under the same names; `security` is unchanged.
- [ ] A docs-only PR (task file / PLAN only) finishes in under 3 minutes with `verify`, `e2e`, `security` green; a PR touching `docs/features/` runs the full e2e.
- [ ] A PR not touching `scripts/`, `infra/`, `.github/`, `.claude/` skips the script tests; one touching them runs them; pushes to `main` always run them.
- [ ] Wall time for a code PR from push to the last required check is under 9 minutes on a warm cache (report cold and warm times in the PR).
- [ ] `infra/scripts/test-workflows.sh` passes and gains checks for: every new `actions/*` pinned by SHA, `persist-credentials: false` on every checkout, no `continue-on-error`, the gate job failing when a needed job fails or is cancelled (not skipped on docs-only).
- [ ] `bash scripts/test-hooks.sh` passes.

## Progress log

## Parking lot
