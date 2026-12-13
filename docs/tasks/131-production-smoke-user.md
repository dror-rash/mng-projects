# Task 131: A test user for automated checks on production

- **Status:** done
- **Type:** infra
- **Milestone:** POC follow-up
- **Epic:** none
- **Security review:** yes (a standing login on `main`, credentials in CI, a public Actions log)
- **Zone / package:** `.github/workflows/deploy.yml`, `e2e/`, `apps/dashboard` (seed), `infra/README.md`
- **Feature file:** `docs/features/production-smoke.feature` (new)

Live progress (lane, step, blockers) is on the board: `python3 scripts/task.py show 131`.

## Why
Nothing checks `main` after it deploys: previews run `@smoke`/`@poc` with throwaway sign-ups, but production is only checked by hand, and only the signed-out pages can be checked without the owner's password. A dedicated test account lets CI (and Claude, on request) sign in to production and confirm the app works after every deploy.

## Scope
- **One test account on `main`**, used only by automation: its own workspace, separate from the owner's real data and from the `DEMO_EMAIL` demo account.
- **Credentials as repository secrets** `SMOKE_EMAIL` and `SMOKE_PASSWORD` (question 2), masked in the public log like `DEMO_EMAIL` (task 076).
- **Seeded data in its workspace:** reuse `seed:demo --deploy --email "$SMOKE_EMAIL"` (same skip/refuse rules: a single-member workspace the account administers, seeded once), so the checks have a customer → site → project → visit to open.
- **A `@prod-smoke` scenario that only reads:** sign in, the dashboard, customer "Brightline Studios" → site "Haifa warehouse" → project "Mobile app" → its Work tab's readings, log out. No create, upload, invite, delete or language change (the language is saved per user, so switching it would write) (question 3).
- **A `Smoke test production` step in `deploy.yml`**, on pushes to `main` only, after `Seed demo data`, with `BASE_URL` = the shell URL and `E2E_TAGS="@prod-smoke"`, one worker, `--trace=off`, no uploaded report. Skips with a notice while the secrets aren't set. Fails the run on a failed check (question 4).
- `infra/README.md`: a "Production smoke account" section (sign up with `SMOKE_EMAIL`, open the dashboard once, set the two secrets, re-run the latest `main` Deploy).

## Out of scope
- Creating the account by automation, or storing its password anywhere but GitHub secrets (the owner signs up by hand, as for the demo account).
- Writes on production (uploads, invites, edits); a separate staging environment.
- Scheduled runs between deploys (parking lot).

## Acceptance criteria
- [x] `@prod-smoke` signs in as the test account and walks dashboard → customer → site → project → readings, then logs out. → `production-smoke.feature`, green locally against a seeded account.
- [x] The scenario writes no business data: every business table's row count is the same after a run (auth bookkeeping only: a session that logout removes, rate-limit and lockout rows). → local run, 24 tables compared.
- [x] The steps run only on pushes to `main`, skip with a notice without the secrets, and never print the email or password. → review of `deploy.yml`; the seed step's logic run with stand-ins (none set, both, one failing, one skipping).
- [x] `seed:demo --deploy` seeds the smoke account's workspace once and skips afterwards, with the existing refusals. → no code change needed: run locally on a second account (seeded, then skipped).
- [x] Failed runs leave no trace or report with the session cookie in a public place. → `--trace=off`, no artifact upload; both values are secrets, so the log masks them.
- [x] Every other run (local, CI, previews) leaves `@prod-smoke` out. → `playwright.config.ts` default tags; `playwright test --list` shows 0.
- [x] The first `main` deploy after merge seeds the account and the check passes. → run after #156: smoke workspace seeded, `smoke` job 1 passed; no test-account address in the log.

## Security notes
- A standing production login with known credentials in CI. Least privilege: the account administers only its own empty-then-seeded workspace; it must not be a member of the owner's workspace, and the seed refuses an account in more than one workspace.
- The repository and its Actions logs are public: both values are secrets (masked everywhere), never `vars`; Playwright traces and reports stay off (they would hold the password and cookies).
- `if:` guards don't keep secrets out of same-repo PR runs (they run their branch's own `deploy.yml`): `SMOKE_PASSWORD` belongs in the `production` environment, whose deployment branch rule admits only `main` (owner setting; SEC-61). Forks and Dependabot get no secrets at all.
- Sign-in rate limits: one sign-in per deploy, one worker.
- Touches the security-sensitive paths in `docs/SECURITY.md` (CI workflow, auth): the `security-reviewer` runs. New register entry for the standing account (rotation, what to do if leaked: delete the account, rotate the secret).

## Approach (brief)
Reuse task 076's pieces: the seed's deploy mode with a second email, the masking pattern, and the existing e2e sign-in steps pointed at `BASE_URL`. New: one feature file with read-only scenarios whose sign-in step reads `SMOKE_EMAIL`/`SMOKE_PASSWORD` from the environment instead of signing up, and the `deploy.yml` step. No Terraform change, no ADR.

## Test plan
- Acceptance: `production-smoke.feature` (`@prod-smoke`), run locally against a seeded local account with `SMOKE_EMAIL`/`SMOKE_PASSWORD` set, then on the first `main` deploy.
- Unit: `deploy-seed.test.ts` for a second account; a check that the sign-in step refuses to run without both variables (clear message, no value printed).
- Storybook: none.

## Open questions (owner), answered 2026-12-13
1. **Production only?** **Answered: yes.** Previews already sign up throwaway users per run; a standing account matters only where data persists.
2. **Who creates the account and where does the password live?** **Answered: the owner** (with a script that generated the password and set both secrets without showing it). Recommended was: the owner signs up by hand with an address they control and a generated password, then sets `SMOKE_EMAIL` and `SMOKE_PASSWORD` as repository secrets. Claude does not create production accounts or handle the password.
3. **Read-only checks?** **Answered: yes.** Writes would leave data on production and need cleanup; uploads and invites stay covered by the preview `@poc` flow.
4. **Does a failed smoke check fail the `main` Deploy run?** **Answered: yes** (red run, no rollback). Alternative: a warning only, like the seed.

## Progress log
- 2026-12-11 – Planned at the owner's request ("a test user we can use for automated tests"), after a manual production check could only reach the signed-out pages. Four open questions with recommended defaults.

- 2026-12-13 – Owner answered the four questions with the recommended defaults and set `SMOKE_EMAIL`/`SMOKE_PASSWORD` (a +smoke alias of their own address; a first try with an address on someone else's domain is to be deleted from production by the owner). Signing up on the second run.app URL failed ("Invalid origin"): task 132.
- 2026-12-13 – Built in lane 4: `production-smoke.feature` + `prod-smoke.steps.ts`; `@prod-smoke` excluded from every other run; `Seed demo data` now seeds `DEMO_EMAIL` and `SMOKE_EMAIL` (a failure on one is a warning and the other still runs); `Check production smoke secrets` + `Run Playwright @prod-smoke against production` after it. Local: seeded a second account (then skipped on rerun), the scenario passed twice, row counts unchanged in all 24 tables. Register SEC-61 (Info). `infra/README.md` section.

- 2026-12-13 – `verify` caught `test-workflows.sh` still expecting the old seed command; it now checks the per-account seed, the smoke job (needs deploy, main only, `production` environment, read-only, no id-token or GCP auth, no traces or uploads) and the `@prod-smoke` exclusion: 150 passed.
- 2026-12-13 – Security review: no blocker. INF-1 (Low): the check moved to its own `smoke` job (`needs: deploy`, `environment: production`, `contents: read` only, no GCP auth or id-token; also INF-2); owner to create the `production` environment with a `main`-only branch rule and move `SMOKE_PASSWORD` into it. AUTH-1: a locked account (429) now fails with a plain "locked (task 090)" message. DOC-1: SEC-61 reworded. Acceptance criterion now says "business data".

- 2026-12-13 – Done (PR #156). First `main` run: seeded, `smoke` job green. Owner then created the `production` environment (deployment branch rule: `main` only), signed up a new test account with its password only as that environment's `SMOKE_PASSWORD` (the repository-level one removed; `SMOKE_EMAIL` stays a repository secret for the seed), and deleted the two earlier test accounts and their workspaces from production. The next `main` run seeds the new account before the check.

## Parking lot
- A scheduled run (e.g. hourly) of `@prod-smoke` between deploys, with an alert.
- Automatic rollback to the previous revision when the smoke check fails.
