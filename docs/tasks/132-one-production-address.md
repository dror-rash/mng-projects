# Task 132: One production address: redirect the shell's other run.app URL

- **Status:** in-review
- **Type:** bug
- **Milestone:** POC follow-up
- **Epic:** none
- **Security review:** yes (auth origin, redirects)
- **Zone / package:** `apps/shell`, `packages/auth`
- **Feature file:** none (unit tests on the helper and the middleware; checked on a production build with `curl`)

Live progress (lane, step, blockers) is on the board: `python3 scripts/task.py show 132`.

## Why
Signing up on `https://shell-834250103096.me-west1.run.app` failed with "Invalid origin". Cloud Run serves the `main` shell on two URLs, but `deploy-service.sh` sets `BETTER_AUTH_URL` to the service's `status.url` (`https://shell-qlv4jamw2a-zf.a.run.app`), and production trusts no other origin. The other URL loaded pages, then refused every sign-in and sign-up.

## Scope
- `canonicalRedirect` (`packages/auth/src/canonical-host.ts`): the target for a request on a host other than `BETTER_AUTH_URL`'s, or null. On only for an https `BETTER_AUTH_URL`; the target keeps path and query and is always on that origin.
- `apps/shell/middleware.ts`: a 307 to that target (keeps a POST's method and body; not cached for good, so a later change of `BETTER_AUTH_URL` can't loop), from the `Host` header Cloud Run sets.

## Out of scope
- Trusting both URLs (`trustedOrigins`): two origins would split cookies, and every redirect to login already goes to `BETTER_AUTH_URL`.
- The zones' own run.app URLs (reached directly, not through the shell): unchanged, as before.
- A custom domain (`APP_URL`): the redirect follows whatever `BETTER_AUTH_URL` is.

## Acceptance criteria
- [x] A request to the shell on the other host gets a 307 to `BETTER_AUTH_URL`'s origin with the same path and query, POST included. → `middleware.test.ts`; production build + `curl`.
- [x] A request on the configured host is served as before. → same.
- [x] No change locally, in CI (`http://localhost`) or on previews (no `BETTER_AUTH_URL`). → unit tests; CI e2e.
- [x] The target never leaves the configured origin, whatever the path. → `canonical-host.test.ts`.
- [ ] After the `main` deploy, sign-up on the other URL lands on the configured one and works. → by hand.

## Security notes
Touches auth's origin handling (a security-sensitive path): the `security-reviewer` runs. No new trusted origin; the redirect target's origin is fixed by configuration, never by the request (no open redirect). `Host`, not `x-forwarded-host`: Cloud Run sets `Host` to the requested URL, and a forged `x-forwarded-host` would otherwise skip or steer the check.

Security review (2026-12-13): no exploitable issue, no open redirect, no new trusted origin. Applied: 307 instead of 308 (WEB-1, Low: a cached permanent redirect would loop if `BETTER_AUTH_URL` ever flips), and the `infra/README.md` note that a proxy in front of `APP_URL` must keep `Host` (WEB-2, Info). WEB-3 (Info): a POST from a tab opened on the other host before the deploy still fails once (the browser sends `Origin: null` after a cross-origin redirect); correct, and not a reason to add a trusted origin. No register change.

## Approach (brief)
Redirect to one canonical origin instead of widening the trusted origins. No infra change, no ADR.

## Test plan
- Unit: `canonical-host.test.ts` (8), `apps/shell/middleware.test.ts` (3).
- Production build of the shell with an https `BETTER_AUTH_URL`: `curl` with each `Host` (307 with the right `Location`; 200 on the configured host).
- CI: verify, e2e (unchanged behavior on `http://localhost`).

## Progress log
- 2026-12-13 – Found by the owner signing up for task 131's test account on the me-west1 URL. Fixed in lane 3: helper + shell middleware, tests first (red, then 11 green); lint, typecheck and tests for `@repo/auth` and `@repo/shell` pass; production build checked with `curl` (POST and GET on the other host → 308 to the configured origin, before the review's change to 307; configured host → 200).
- 2026-12-13 – Security review: WEB-1 (Low) and WEB-2 (Info) applied; WEB-3 (Info) noted. Board: review → pr.

## Parking lot
- Make the me-west1 URL the canonical one (`BETTER_AUTH_URL`) instead: nicer, but it signs everyone out once.
