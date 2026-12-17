# Task 137: Structured JSON logging

- **Status:** ready for review
- **Type:** infra
- **Milestone:** POC follow-up
- **Epic:** none
- **Security review:** yes (logs must carry no personal data; the logger redacts and the request context holds a role, never a user)
- **Zone / package:** `packages/log` (new), `packages/auth`, `apps/shell`, `apps/dashboard`, `apps/example-zone` (`instrumentation.ts`)
- **Feature file:** none (no user-visible behaviour; unit tests and a manual check of a production build)

Live progress (lane, step, blockers) is on the board: `python3 scripts/task.py show 137`.

## Why
Logs are free text today, so Cloud Logging can't filter them by field, Error Reporting can't group errors, and nothing links a line to its request. An operations system (`mng-ops`, separate) will read the logs and open an issue for each new bug; it needs one JSON object per line in Cloud Logging's format, with no personal data.

## Scope
- `packages/log`: the given logger (`redact.ts`, `context.ts`, `logger.ts`, `index.ts`) and its tests, converted to Vitest. Import specifiers without `.js` (repo convention); nothing else changed.
- Each zone's `instrumentation.ts` creates the logger, patches `console.*` and installs the process crash handlers before anything else logs.
- Request context on every request (trace from Cloud Run's headers, an anonymous request id), and the user's workspace role once known. Never a name, email or user id.
- Next's `onRequestError` as the global error handler: `log.error("request failed", err, { event: "http.error", route, method, status })`, no bodies, query strings or headers.
- Server-side `catch` blocks that swallow an error log it with an `<domain>.<action>.failed` event.
- One `log.info` business event per main flow (list in `docs/ops/EVENTS.md`).
- `docs/ops/DECISIONS.md`: where this repo differs from the brief.

## Out of scope
- Deploy env vars (`GOOGLE_CLOUD_PROJECT`, `APP_ENV`, `RELEASE`, `LOG_LEVEL`): task 141.
- Staging: task 139.
- Client-side (browser) error reporting.

## Acceptance criteria
- [x] The logger's tests pass under `pnpm test`.
- [x] Locally, every line a zone writes to stdout is one JSON object with `severity` and `message`.
- [x] An error thrown in a server action or route handler is logged once in Error Reporting's format, with its stack in `message`.
- [x] A request carrying an email address leaks it into no log line.
- [x] Every main flow writes its business event, and its fields hold ids, enums, counts or durations only.

## Security notes
Logs leave the app, going to Cloud Logging and then to `mng-ops`. The logger redacts emails, phone numbers, long digit runs, tokens and keys, and drops values of sensitive keys. The request context carries a role (`admin`, `auditor`, `worker`, `partner`), never a user. Invite tokens are in the path (task 028), so request paths are never logged in full: `route` is the route pattern, not the URL.

## Approach (brief)
Next has no hand-written server entry point, so the start-up hook is `instrumentation.ts` `register()` (Node runtime only). Request context: wrap the Node HTTP server's `request` event in `runWithLogContext`, so AsyncLocalStorage covers rendering, server actions and route handlers in the standalone server. The role is set in `workspaceOf()` and `workspaceAccess()`, where it becomes known. Details in `docs/ops/DECISIONS.md`.

## Test plan
- Unit: the logger's given tests (Vitest); the request-context wrapper; the role being set; the error hook's fields.
- Manual: run a zone locally, make requests, and check the output (DISCOVERY A7).

## Progress log
- 2026-12-14 – Discovery done (`docs/ops/DISCOVERY.md`).
- 2026-12-14 – Logger package, start-up in every zone, request context and role, global error handler, swallowed
  errors logged (A1–A4).
- 2026-12-14 – Business events: auth plugin, and 54 dashboard events (A5, `docs/ops/EVENTS.md`). Full suite green
  on Node 22: lint 11/11, typecheck 11/11, tests (dashboard 108 files, 721 tests).
- 2026-12-14 – Manual check (A7) on production builds of the shell and dashboard: Ready lines are JSON; sign-up,
  failed and good sign-in, workspace and customer creation each wrote one INFO event; the customer event carried
  `user_role: "admin"`; a throwing route wrote one ERROR line per request with `http.error`, route, trace and stack;
  no email, name or password in any line.

- 2026-12-16 – The owner asked for two fixes in the given `redact.ts`: URL-encoded emails are redacted, and UUIDs are
  no longer cut by the digit-run rule (DECISIONS D15).

## Parking lot
- Report browser errors (`error.tsx`) to the server.
