# Task 131: A test user for automated checks on production

- **Status:** todo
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
- **A `@prod-smoke` set that only reads:** sign in, the dashboard overview shows the seeded project, open customer → site → project → visit, switch language to Hebrew and back, sign out. No create, upload, invite or delete (question 3).
- **A `Smoke test production` step in `deploy.yml`**, on pushes to `main` only, after `Seed demo data`, with `BASE_URL` = the shell URL and `E2E_TAGS="@prod-smoke"`, one worker, `--trace=off`, no uploaded report. Skips with a notice while the secrets aren't set. Fails the run on a failed check (question 4).
- `infra/README.md`: a "Production smoke account" section (sign up with `SMOKE_EMAIL`, open the dashboard once, set the two secrets, re-run the latest `main` Deploy).

## Out of scope
- Creating the account by automation, or storing its password anywhere but GitHub secrets (the owner signs up by hand, as for the demo account).
- Writes on production (uploads, invites, edits); a separate staging environment.
- Scheduled runs between deploys (parking lot).

## Acceptance criteria
- [ ] `@prod-smoke` signs in as the test account on the `main` URL and walks overview → customer → site → project → visit, then signs out. → scenarios in `production-smoke.feature`.
- [ ] The scenarios change nothing: after a run the workspace's row counts are unchanged. → review of the steps; a local run against a seeded account comparing counts.
- [ ] The step runs only on pushes to `main`, skips with a notice without the secrets, and never prints the email or password. → review of `deploy.yml`; the first `main` run's log.
- [ ] `seed:demo --deploy` seeds the smoke account's workspace once and skips afterwards, with the existing refusals. → existing `deploy-seed.test.ts` plus a case for the second email.
- [ ] Failed runs leave no trace or report with the session cookie in a public place. → review (`--trace=off`, no artifact upload).

## Security notes
- A standing production login with known credentials in CI. Least privilege: the account administers only its own empty-then-seeded workspace; it must not be a member of the owner's workspace, and the seed refuses an account in more than one workspace.
- The repository and its Actions logs are public: both values are secrets (masked everywhere), never `vars`; Playwright traces and reports stay off (they would hold the password and cookies).
- Only `push` to `main` gets the secrets (PRs from forks and Dependabot never do).
- Sign-in rate limits: one sign-in per deploy, one worker.
- Touches the security-sensitive paths in `docs/SECURITY.md` (CI workflow, auth): the `security-reviewer` runs. New register entry for the standing account (rotation, what to do if leaked: delete the account, rotate the secret).

## Approach (brief)
Reuse task 076's pieces: the seed's deploy mode with a second email, the masking pattern, and the existing e2e sign-in steps pointed at `BASE_URL`. New: one feature file with read-only scenarios whose sign-in step reads `SMOKE_EMAIL`/`SMOKE_PASSWORD` from the environment instead of signing up, and the `deploy.yml` step. No Terraform change, no ADR.

## Test plan
- Acceptance: `production-smoke.feature` (`@prod-smoke`), run locally against a seeded local account with `SMOKE_EMAIL`/`SMOKE_PASSWORD` set, then on the first `main` deploy.
- Unit: `deploy-seed.test.ts` for a second account; a check that the sign-in step refuses to run without both variables (clear message, no value printed).
- Storybook: none.

## Open questions (owner)
1. **Production only?** Recommended: yes. Previews already sign up throwaway users per run; a standing account matters only where data persists.
2. **Who creates the account and where does the password live?** Recommended: the owner signs up by hand with an address they control and a generated password, then sets `SMOKE_EMAIL` and `SMOKE_PASSWORD` as repository secrets. Claude does not create production accounts or handle the password.
3. **Read-only checks?** Recommended: yes. Writes would leave data on production and need cleanup; uploads and invites stay covered by the preview `@poc` flow.
4. **Does a failed smoke check fail the `main` Deploy run?** Recommended: yes (red run, no rollback). Alternative: a warning only, like the seed.

## Progress log
- 2026-12-11 – Planned at the owner's request ("a test user we can use for automated tests"), after a manual production check could only reach the signed-out pages. Four open questions with recommended defaults.

## Parking lot
- A scheduled run (e.g. hourly) of `@prod-smoke` between deploys, with an alert.
- Automatic rollback to the previous revision when the smoke check fails.
