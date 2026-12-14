# Decisions: where this repository differs from the logging and staging brief

Each entry says what the brief asked, what this repository does instead, and why. Facts are in `DISCOVERY.md`.

## Logging (task 137)

### D1. The logger is a workspace package, `packages/log` (`@repo/log`), not `src/lib/log/`
The repository is a monorepo of three Next.js zones that may not import from each other (CLAUDE.md rule 4). Shared
code lives in `packages/*`. Every zone uses the same logger through `@repo/log`.

### D2. Import specifiers have no `.js` extension
Every one of the repository's ~620 relative imports is extensionless (TypeScript `moduleResolution: Bundler`; Next
and Vitest resolve them). The four files and the test are otherwise exactly as given.

### D3. One token changed in `context.ts`; `noUncheckedIndexedAccess` off for the package's test
The repository's base `tsconfig` turns on `noUncheckedIndexedAccess`, and every zone compiles `@repo/log`'s source
with it. The given `context.ts` passes `m[3]` (typed `string | undefined`) to `Number.parseInt`, which fails the
zones' typecheck. It now reads `m[3] ?? "00"`. Behaviour is the same: the regex always captures that group. The
given test indexes `lines[0]` without checks, so `packages/log/tsconfig.json` turns the flag off for the package,
leaving the test as given. The zones keep the stricter setting.

### D4. The test runs under Vitest, with `node:assert`
The test imports `test` from `vitest` instead of `node:test` and keeps `node:assert/strict`. No assertion changed. It
runs with `pnpm test` like every other package.

### D5. The lockfile change is the new package only
`pnpm install` on macOS also dropped the `libc: [glibc|musl]` markers from native packages. Those markers choose the
right binaries in the Alpine (musl) Docker build, so only the `packages/log` importer entry was kept.

### D6. Start-up is each zone's `instrumentation.ts`, not an entry point
The zones run Next's generated standalone `server.js`; there is no `src/index.ts` to edit. Next calls
`instrumentation.ts` `register()` once per server process, before it serves anything. `register()` calls
`startLogging()` from `@repo/log/server`, which runs `patchConsole` and `installProcessHandlers` and wraps requests
(D8). The import sits inside `if (process.env.NEXT_RUNTIME === "nodejs")` so the edge build drops it: the logger
needs `node:http` and AsyncLocalStorage. Next prints four banner lines (`▲ Next.js …`, `Local:`, `Starting...`)
before `register()` runs, so those stay plain text: four `textPayload` entries per instance start.

### D7. One logger and one context per process, through `globalThis` (`@repo/log/server`)
Next bundles `instrumentation.ts`, pages, server actions and route handlers separately and may load a package
more than once. Two copies would mean two AsyncLocalStorages: a role set in one would be missing from lines written
by the other. `server.ts` (new, beside the given files) keeps the first copy's logger and context on `globalThis`;
app code imports `log` and `setLogContext` from `@repo/log/server`, not from `@repo/log`. Checked against a real
`next build` and standalone server: route-handler lines carry the trace and request id set by the request wrapper.

### D8. Request context wraps the Node HTTP server's `request` event
Next's middleware runs separately from the render and can't hold an AsyncLocalStorage around it. `wrapRequests()`
wraps `http.Server.prototype.emit("request")` in `runWithLogContext({ ...traceFromHeaders(req.headers), requestId })`,
so rendering, server actions and route handlers all see it. `requestId` is a random UUID per request.

### D9. The role is set where it becomes known, and it is a workspace role
Roles in this app are per workspace: `admin`, `auditor`, `worker`, `partner` (no `member`). `setLogContext({
userRole })` is called in `workspaceOf()` (every page through `requireWorkspace`, and workspace actions through
`requireWorkspaceForAction`) and in `workspaceAccess()` (record actions that check the role). Actions that only use
the SQL `can_*` checks (most task and project writes) don't resolve a role, so their lines have no `user_role`.
Resolving it there would add a database round trip to every write; left out deliberately.

### D10. The global error handler is Next's `onRequestError`, and each error is logged once
There is no Express-style error middleware. `onRequestError` (instrumentation.ts) receives every error Next turns
into a 500 (render, server action, route handler) and calls `logRequestError`: `log.error("request failed", err, {
event: "http.error", route, route_type, method, status: 500 })`. `route` is the route pattern (`/invite/[token]`),
never the URL, which can carry an invite token. No body, query or headers. Next itself also prints the error with
`console.error`, before the hook for route handlers. Errors printed during a request are held until the response
closes and dropped if the hook logged the same error, so Error Reporting gets one entry per error, with the hook's
fields. Checked with a real build: three calls to a throwing route gave three ERROR lines, all `http.error`.

### D11. Swallowed errors that must not leak storage paths log an error made at the call site
`workspace-files.ts` and `unfinished-uploads.ts` deliberately never log the storage error (its message names
objects; task 086, SEC-08, with a test). They now call `log.error(message, new Error(...), { event })` with an
error created there: Error Reporting gets a stack and groups by call site, and the storage message still stays out.
Events: `workspace.files.delete.failed`, `attachments.stale_cleanup.failed` (and `…skipped` as a warning).

### D12. A malformed `BETTER_AUTH_URL` warns with `console.warn`, once per process
`packages/auth/src/redirect.ts` also runs in edge middleware, where `@repo/log/server` can't load. In the Node runtime
the patched console makes the warning a structured WARNING line. The value itself is never logged.

### D13. Auth events come from a Better Auth plugin in `@repo/auth`

Sign-up, sign-in and sign-out are Better Auth endpoints, not server actions, so the business events for them come
from an `after` hook plugin (`packages/auth/src/auth-events.ts`), registered in `authOptions`. A failure logs
`auth.<flow>.failed` with the HTTP status only. `@repo/auth` gains a dependency on `@repo/log`; the lockfile change is
that one importer entry (as D5).

### D14. Business events: names, fields, and what is left out

- `event` is `<domain>.<thing>.<past-tense verb>` (`task.status.changed`), `feature` is the feature folder.
- No user or person ids at all (the brief allows internal record ids; a user id is still *who*). Assignment is a
  boolean (`assigned`), contacts log their customer's or site's id, and `partner_id` is a company record.
- From/to values are logged only where the action already has them; no query was added for logging. Hence
  `project.lifecycle.changed` has `to_lifecycle` only, and `task.updated` has `assigned` after the save.
- To get those values without a query, a few actions now return more from their transaction
  (`changeStageAction`, `changeMembership`, `deleteCustomerAction`), and the partner assign/unassign
  insert/delete gained `.returning()`.
- Business events are INFO; the full list is `docs/ops/EVENTS.md`.

## Open findings

- **URL-encoded emails get past the given redactor.** `dana%40example.com` is not matched by the email pattern in
  `redact.ts`. No code here logs URLs or query strings, but Next or a library could. Suggested fix, a change to the
  given file: decode `%40` before matching, or add a pattern for `%40`. Not made without the owner's say.
- Better Auth's own warnings arrive with ANSI colour codes in `message` (it formats for a terminal). Harmless.
- **The given redactor can cut into ids.** It replaces any whole-word run of 9+ digits with `[REDACTED_NUM]`. A UUID
  whose last 12-character group is all digits (about 1 in 300) loses that group in `*_id` fields. Suggested fix, a
  change to the given file: skip UUID-shaped values. Not made without the owner's say.
- **The redactor drops values of keys containing `address`, `session` or `auth`.** Event field names avoid them.
