# Task 137: Structured JSON logging

- **Status:** in progress
- **Type:** infra
- **Milestone:** POC follow-up
- **Epic:** none
- **Security review:** yes (logs must carry no personal data; the logger redacts and the request context holds a role, never a user)
- **Zone / package:** `packages/log` (new), `apps/shell`, `apps/dashboard`, `apps/example-zone` (`instrumentation.ts`)
- **Feature file:** none (no user-visible behaviour; unit tests only)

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
- Deploy env vars (`GOOGLE_CLOUD_PROJECT`, `APP_ENV`, `RELEASE`, `LOG_LEVEL`): task 138.
- Staging: task 139.
- Client-side (browser) error reporting.

## Acceptance criteria
- [ ] The logger's tests pass under `pnpm test`.
- [ ] Locally, every line a zone writes to stdout is one JSON object with `severity` and `message`.
- [ ] An error thrown in a server action or route handler is logged once in Error Reporting's format, with its stack in `message`.
- [ ] A request carrying an email address leaks it into no log line.
- [ ] Every main flow writes its business event, and its fields hold ids, enums, counts or durations only.

## Security notes
Logs leave the app, going to Cloud Logging and then to `mng-ops`. The logger redacts emails, phone numbers, long digit runs, tokens and keys, and drops values of sensitive keys. The request context carries a role (`admin`, `auditor`, `worker`, `partner`), never a user. Invite tokens are in the path (task 028), so request paths are never logged in full: `route` is the route pattern, not the URL.

## Approach (brief)
Next has no hand-written server entry point, so the start-up hook is `instrumentation.ts` `register()` (Node runtime only). Request context: wrap the Node HTTP server's `request` event in `runWithLogContext`, so AsyncLocalStorage covers rendering, server actions and route handlers in the standalone server. The role is set in `workspaceOf()` and `workspaceAccess()`, where it becomes known. Details in `docs/ops/DECISIONS.md`.

## Test plan
- Unit: the logger's given tests (Vitest); the request-context wrapper; the role being set; the error hook's fields.
- Manual: run a zone locally, make requests, and check the output (DISCOVERY A7).

## Progress log
- 2026-12-14 – Discovery done (`docs/ops/DISCOVERY.md`).

## Parking lot
- Report browser errors (`error.tsx`) to the server.
