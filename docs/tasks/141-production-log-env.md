# Task 141: Logging env vars on every Cloud Run revision

- **Status:** in-progress
- **Type:** infra
- **Milestone:** POC follow-up
- **Epic:** none
- **Security review:** no (no new identity, secret or permission; the values are public: environment name, log level, commit SHA)
- **Zone / package:** `infra/scripts/` (`environment.sh`, `deploy-service.sh`), `.github/workflows/deploy.yml`, `infra/README.md`
- **Feature file:** none (deploy configuration; covered by the infra script tests)

Live progress (lane, step, blockers) is on the board: `python3 scripts/task.py show 141`.

## Why
The structured JSON logger reads `GOOGLE_CLOUD_PROJECT` (to link log lines to traces), `APP_ENV`, `RELEASE` and
`LOG_LEVEL` at runtime. Without them on the revisions, production logs carry no environment, no release and no trace
link, and the log level can't differ between `main` and previews.

## Scope
- `deploy-service.sh` sets, on every revision of every zone:
  - `main`: `GOOGLE_CLOUD_PROJECT=$PROJECT`, `APP_ENV=production`, `RELEASE=<short SHA>`, `LOG_LEVEL=INFO`
  - previews: `GOOGLE_CLOUD_PROJECT=$PROJECT`, `APP_ENV=preview`, `RELEASE=<short SHA>`, `LOG_LEVEL=DEBUG`
- `APP_ENV` and `LOG_LEVEL` come from `environment.sh` (the one place that picks per-environment values).
- `RELEASE` comes from the workflow: the Environment step writes `RELEASE=${GITHUB_SHA::7}` to `$GITHUB_ENV`.
  `deploy-service.sh` refuses to deploy without a 7-character hex `RELEASE`.
- `infra/README.md` documents the variables.

## Out of scope
- The logger itself (another lane).
- Terraform changes: `google_cloud_run_v2_service.zone` already ignores `template[0].containers[0].env`, so
  Terraform won't revert or fight these variables.

## Acceptance criteria
- [x] A `main` deploy sets `GOOGLE_CLOUD_PROJECT`, `APP_ENV=production`, `RELEASE`, `LOG_LEVEL=INFO` (test-deploy-service.sh)
- [x] A preview deploy sets `GOOGLE_CLOUD_PROJECT`, `APP_ENV=preview`, `RELEASE`, `LOG_LEVEL=DEBUG` (test-deploy-service.sh)
- [x] `deploy-service.sh` deploys nothing without `RELEASE` or with a malformed one (test-deploy-service.sh)
- [x] `environment.sh` gives `APP_ENV` and `LOG_LEVEL` per environment (test-environment.sh)
- [x] `deploy.yml` sets `RELEASE` from `GITHUB_SHA` before the first deploy (test-workflows.sh)

## Security notes
No data, roles, identities or secrets change. The new values are not secret: the commit SHA is already in the public
Actions log and the PR comment. `--set-env-vars` still replaces the whole env list, so a revision never keeps the
other environment's values.

## Approach (brief)
- `APP_ENV`/`LOG_LEVEL` live in `environment.sh` next to `DB_POOL_MAX`, so the per-environment choice stays in one file.
- `RELEASE` is an env var the workflow passes, not computed in `deploy-service.sh` from `GITHUB_SHA`: the script stays
  usable and testable outside Actions, and a missing value fails loudly instead of deploying `RELEASE=` empty. GitHub
  expressions have no substring function, so the Environment step derives `${GITHUB_SHA::7}` (the same form as the
  preview PR comment) and writes it to `$GITHUB_ENV` for the later steps.
- On a `pull_request` run `GITHUB_SHA` is the PR's merge commit, which is also what `BUILD_CONTEXT` builds, so
  `RELEASE` names the commit actually in the image (not the PR head SHA).
- `GOOGLE_CLOUD_PROJECT` is `$PROJECT` in both environments (previews run in the same project).

## Test plan
- Acceptance: none (no user-visible behaviour).
- Unit: `bash infra/scripts/test-deploy-service.sh`, `bash infra/scripts/test-environment.sh`,
  `bash infra/scripts/test-workflows.sh`.
- Storybook: none.

## Progress log
- 2026-12-14 – task file; tests red, then implementation.
- 2026-12-14 – green: test-deploy-service 24/24, test-environment 57/57, test-workflows 153/153; lint and typecheck pass. Not deployed: merging to `main` deploys production.
- 2026-12-17 – Renumbered from 138 to 141: PR #176 (faster CI) also took 138 and merged first.

## Parking lot
- Cloud Run also sets `K_REVISION`; the logger could add it as a field if a revision name is ever wanted.
