# Discovery: structured logging and a staging environment

Written 2026-12-14 against `main` at `3a3f31d`. Production facts come from read-only `gcloud` describe/list calls.
This repository is public, so this file names resources but leaves out URLs, account ids and addresses.

## Runtime
- **Node 22** (`.nvmrc`, `engines >=22`, `node:22-alpine` pinned by digest in `Dockerfile`). pnpm 10 + Turborepo.
- **Next.js 15.5 (App Router), multi-zone**, not one server. Three apps, each its own Cloud Run service:
  - `apps/shell`: public origin, landing, login, sign up, Better Auth's `/api/auth/*`. It rewrites `/dashboard/*` and
    `/example/*` to the other zones' `run.app` URLs, **fixed at build time** (`apps/shell/next.config.ts`).
  - `apps/dashboard`: the product (`basePath: /dashboard`).
  - `apps/example-zone`: a template zone (`/example`).
- **No hand-written entry point.** Each image runs Next's standalone `apps/<zone>/server.js`. The equivalent hook
  for "before anything else logs" is Next's `instrumentation.ts` `register()`. None exists today.
- **Modules:** the apps have no `"type"` field, so they are CommonJS. `packages/*` are `"type": "module"`. TypeScript
  uses `module: ESNext`, `moduleResolution: Bundler`. About 620 relative imports, all without extensions.

## Current logging
- No logging library and no custom logger.
- `console.*` in app runtime code: **3 call sites**, all in the dashboard:
  - `features/attachments/unfinished-uploads.ts:54,57`
  - `features/workspaces/workspace-files.ts:17`
- CLI scripts (`seed-demo.ts`, `reset-local.ts`) have 14 more. They are not part of the running app.
- Everything else on stdout or stderr comes from Next itself and from Better Auth's default console logger.
- `apps/dashboard/next.config.ts` keeps `/invite/` out of Next's request logging. `infra/logging.tf` excludes invite
  URLs from Cloud Run request logs, because the token is in the path.
- Severity in Cloud Logging today comes only from stderr classification. `infra/monitoring.tf`'s runbook already
  searches `severity>=ERROR`.

## Errors
- **No global error handler and no `onRequestError`.**
  - Server actions (18 `"use server"` files) throw `Error("Unauthorized" | "Not found" | …)` or return `{ ok: false }`.
  - Uncaught throws go to Next's default stderr log, with a `digest` sent to the client.
- **Error boundaries:** only `apps/dashboard/app/error.tsx`, which ignores the error. There is no `global-error.tsx`,
  and the shell and example-zone have none.
- **Route handlers** have no try/catch:
  - `shell/app/api/auth/[...all]`
  - `dashboard/app/invite/[token]`
  - `dashboard/app/attachments/[attachmentId]`
- **No `process.on("uncaughtException" | "unhandledRejection")`.**
- **`catch` blocks that swallow errors on the server:**
  - `packages/auth/src/redirect.ts:14`: a malformed `BETTER_AUTH_URL` is ignored silently. Worth a log.
  - `workspace-files.ts:15`: logs only ids, without the error.
  - `unfinished-uploads.ts:51`: `allSettled` drops the rejection reasons.
  - The remaining server-side catches are URL-validation parses (`redirect.ts:38`, `organization-input.ts:57`). They
    are expected and stay as they are.
- **Client-side catches** (`task-board.tsx:137`, `attachment-uploader.tsx:47`, `copy-button.tsx:38`, `theme.ts:36`)
  run in the browser. Their output never reaches Cloud Logging. Their server half is the action, which is covered by
  the server error hook.

## Auth and role
- Better Auth, email and password only (`packages/auth/src/options.ts`).
  - `getSession()` is in `packages/auth/src/server.ts:25`.
  - Middleware checks only for the cookie.
  - The dashboard wraps it in `requireSession` / `requireActionSession` (`features/auth/require-session.ts`).
- **Roles are per workspace:** `admin`, `auditor`, `worker`, `partner` (`features/access/roles.ts:5`). There is no
  `member` role. A user can have different roles in different workspaces.
- **Where the role becomes known:**
  - `workspaceOf()` in `features/workspaces/require-workspace.ts:13`. Pages reach it through `requireWorkspace`, and
    workspace actions through `requireWorkspaceForAction`.
  - `workspaceAccess()` in `features/access/require-change.ts:56`, for actions that work on a record. It calls the
    SQL function `access_role`.
- **Task, project and attachment actions** call `requireActionSession` + `withAccess` and rely on SQL `can_*`
  checks. They don't resolve the role unless they go through `require-change.ts`.
- `withAccess(userId, fn)` (`packages/db/src/client.ts:47`) already keeps per-request AsyncLocalStorage, for
  row-level security.

## Main business flows (`apps/dashboard/features/…` unless stated)

| Flow | File | Function |
|---|---|---|
| Sign up | `apps/shell/features/auth/signup-form.tsx` → Better Auth `/api/auth/sign-up/email` | client `authClient.signUp.email` |
| Login | `apps/shell/features/auth/login-form.tsx` → `/api/auth/sign-in/email` | client `authClient.signIn.email` |
| Logout | `packages/auth/src/components.tsx` | `SignOutButton` |
| Create / update / delete project | `projects/actions.ts` | `createProjectAction`, `updateProjectAction`, `deleteProjectAction` |
| Cancel / reopen, copy project | `projects/actions.ts`, `projects/copy-project.ts` | `setProjectLifecycleAction`, `copyProjectAction` |
| Project stage change | `projects/stage-actions.ts` | `changeStageAction` |
| Stage checklist item | `projects/checklist-actions.ts` | `toggleChecklistItemAction` |
| Create / update / delete task | `tasks/actions.ts` | `createTaskAction`, `updateTaskAction`, `deleteTaskAction`, `deleteTaskFromPageAction` |
| Task status change | `tasks/actions.ts` | `updateTaskStatusAction` |
| Assignment | `tasks/actions.ts` (an `assigneeId` field of create/update; no separate action) | `createTaskAction`, `updateTaskAction` |
| Comments | **none.** Nearest: customer notes in `organizations/notes/actions.ts` | `addNoteAction`, `deleteNoteAction` |
| Reports | uploaded files of kind `report` (`attachments/actions.ts`) | `startUploadAction`, `finishUploadAction`, `deleteAttachmentAction`; download `app/attachments/[attachmentId]/route.ts` |
| Exports | **none** (no CSV or PDF generation) | |
| Customers, contacts | `organizations/actions.ts`, `organizations/contacts/actions.ts` | `create/update/deleteCustomerAction`, contact actions |
| Sites, visits, readings | `sites/actions.ts`, `visits/actions.ts`, `readings/actions.ts`, `reading-forms/actions.ts` | `create…Action` and friends; `publishFormAction` |
| Workspaces, invites, members | `workspaces/actions.ts`, `workspaces/settings-actions.ts` | `createWorkspaceAction`, `createInviteAction`, `joinWorkspaceAction`, `changeRoleAction`, `removeMemberAction`, `deleteWorkspaceAction` |
| Partners, crews | `partners/actions.ts`, `crews/actions.ts` | `createPartnerAction`, `assignCustomerAction`, `addCrewMemberAction` |
| Restore deleted | `deleted/actions.ts` | `restoreAction` |

- Task statuses: `todo`, `in_progress`, `done`.
- Priorities: `high`, `medium`, `low`.
- Project stages: `inquiry` … `closed` (8 stages).

## Deploy
- **GitHub Actions `deploy.yml`, Workload Identity Federation, no keys.**
  - A pull request deploys to `<zone>-preview` services (tagged, no-traffic revisions) in the **same project**, with
    their own `app_preview` database on the **same Cloud SQL instance**.
  - **Every push to `main` deploys production automatically.** Then a `smoke` job (task 131, GitHub `production`
    environment) runs `@prod-smoke` read-only checks with a seeded test account.
- **Build:** `docker/build-push-action` from the Git tree of the commit.
  - Order: example-zone and dashboard first, then the shell, with their URLs as build args.
  - Tagged `:<full sha>` in Artifact Registry `images` (previews use `images-preview`).
  - Deployed **by digest** through `infra/scripts/deploy-service.sh`, which sets every env var and secret explicitly
    with `--set-*`. Names per environment come from `infra/scripts/environment.sh`.
- **Infrastructure:** Terraform in `infra/` (state in a GCS bucket). Services, the database, secrets, IAM, WIF,
  buckets, alerts and the budget are all in Terraform. CLAUDE.md rule 10: GCP changes only through `infra/`, and
  never deploy production by hand.
- **Migrations:** `drizzle-kit migrate` (`pnpm db:migrate`) runs in the deploy job through the Cloud SQL proxy as the
  owner login, under an advisory lock (`with-db-lock.mjs`). Then `provision-db-logins.mjs` and
  `check-runtime-role.mjs` run.
- **Pending ADR-0015 (proposed):** a load balancer replacing the shell rewrites, and gating the `main` deploy behind a
  `production` environment. Both touch this task.

## Production configuration (read-only)
- **Project:** `vars.GCP_PROJECT_ID`, region `me-west1`.
- **Cloud Run services:** `shell`, `dashboard`, `example-zone`. Each has its own runtime service account
  `<zone>-runtime`.
  - 1 vCPU, 512 MiB, min 0, max 1 instance, CPU always allocated (`cpu-throttling: false`), ingress all, public
    (`allUsers` invoker).
- **Env var names (all zones):** `CLOUD_SQL_CONNECTION_NAME`, `DB_USER`, `DB_NAME`, `DB_POOL_MAX`,
  `ALLOW_PREVIEW_ORIGINS`, `BETTER_AUTH_URL`. The dashboard also has `STORAGE_BUCKET`.
  - Build-time, shell only: `EXAMPLE_ZONE_URL`, `DASHBOARD_ZONE_URL`.
  - Not set: `GOOGLE_CLOUD_PROJECT`, `APP_ENV`, `RELEASE`, `LOG_LEVEL`.
- **Secrets mounted:** `better-auth-secret`, `db-runtime-password`.
  - In the project: `better-auth-secret`, `better-auth-secret-preview`, `db-password`, `db-runtime-password`,
    `db-preview-owner-password`, `db-preview-password`.
  - Repository secrets: `DEMO_EMAIL`, `SMOKE_EMAIL` (+ `SMOKE_PASSWORD` per task 131).
- **Database:** Cloud SQL `app-db`.
  - Postgres 16, `db-f1-micro`, Enterprise, zonal (`me-west1-b`), 10 GB SSD, backups on.
  - Public IP on with no authorized networks; the connector socket is used.
  - Deletion protection is off on the instance (Terraform has `db_deletion_protection`).
  - Databases `app` and `app_preview`. Logins: `app` (owner), `app_runtime`, `preview_owner`, `preview_runtime`.
    Row-level security through `-c role=app_user`.
- **Files:** GCS buckets `<project>-files` and `<project>-files-preview`, with URLs signed by the runtime identity.
- **Domains:** none. The shell's `run.app` URL is the address (`BETTER_AUTH_URL`; task 132 redirects the other one).
  I couldn't list domain mappings because the `gcloud beta` component isn't installed.

## Outbound integrations (rule 0.4)

| Integration | Present? | Notes |
|---|---|---|
| Email (app) | **No** | No provider. Better Auth has no verification, reset or invite mail. Invites are copy-paste links |
| SMS, webhooks, calendar, payments, analytics | **No** | No dependencies and no server-side `fetch` to external hosts |
| SSO / OAuth | **No** | Email and password only |
| Maps | Link only | `features/sites/maps-link.ts` builds a Google Maps search URL that the *user's browser* opens. No API key |
| Google Cloud Storage | **Yes** | `packages/storage`, `STORAGE_BUCKET`. Staging gets its own bucket |
| Cloud SQL | **Yes** | Staging gets its own instance |
| Monitoring alert email | Infra | `infra/monitoring.tf` mails the owner. Staging alerts, if any, go to the same owner address, never a customer |

The app never contacts a person or a customer system. The two real dependencies, the database and the bucket, are
per environment by construction.

## Tests
- **Vitest 3:** `pnpm test` (turbo, every package with a `test` script).
- **Database tests:** `pnpm --filter <pkg> test:db`, which need `pnpm db:up` plus migrations.
- **Playwright + playwright-bdd acceptance tests:** `pnpm test:e2e`, Gherkin in `docs/features/*.feature`.
- **Infra tests:** `pnpm test:infra` (bash + `node --test`), including `test-workflows.sh`, which asserts on
  `deploy.yml`.
- **Before every commit (CLAUDE.md):** `pnpm lint && pnpm typecheck`.
