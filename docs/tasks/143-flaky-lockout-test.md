# Task 143: Fix the flaky sign-in lockout test timeout

- **Status:** in-progress
- **Type:** bug
- **Milestone:** none (test upkeep)
- **Epic:** none
- **Security review:** no (test code only; `packages/auth` production code and the lockout rule don't change)
- **Zone / package:** `packages/auth/src/*.test.ts` (the tests that run Better Auth with a memory adapter), plus a small shared test helper in `packages/auth/src/` if it helps. Commit types `test:` / `fix:`.
- **Feature file:** none (no behavior change; the unit tests are the acceptance test)
- **Depends on:** nothing.

## Why
CI `verify` (Node 22, 2-core runner, turbo running every package's tests at once) sometimes fails with
`sign-in-lockout.test.ts > sign-in with the lockout > resets the count on a successful sign-in before the limit:
Test timed out in 5000ms` (run 50121245943, PR for task 097, 2026-12-17). A red `verify` then hides any real failure
behind it, and a rerun is needed.

**Root cause.** Every sign-up and every sign-in through Better Auth runs its real password hasher (scrypt, deliberately
slow): sign-up hashes, a sign-in verifies, and a sign-in for an unknown email hashes too (Better Auth's timing
equaliser, `sign-in.mjs`). The failing test does 1 sign-up + 10 sign-ins (4 wrong, 1 right, 4 wrong, 1 right) = 11 scrypt runs. Measured:
- locally, idle (8 cores): about 80 ms per scrypt; the test takes 783 ms, the file 4–6 s of test time;
- locally under CPU load (14 busy processes on 8 cores): 1509 ms for the test; `answers an email without an account…` 1525 ms;
- CI run 50121245943: 400–600 ms per sign-in (WARN timestamps), so `resets the count…` took 5013 ms and timed out;
  its neighbours took 3.1–3.9 s; `field-checks.test.ts` 6.3 s, `sign-in-language.test.ts` 6.1 s, `auth-events.test.ts`
  2.2 s of test time, all for the same reason.

No timer or lockout window is waited on in real time: the lockout plugin already takes an injected clock (`now`).
The cost is the hashing only, so the tests are slow on any busy machine and fail when 11 hashes exceed 5 s.

## Approach
1. In the unit tests that build `betterAuth({...})` with `memoryAdapter` (`sign-in-lockout.test.ts`,
   `field-checks.test.ts`, `sign-in-language.test.ts`, `auth-events.test.ts`), pass a cheap test hasher through Better
   Auth's own option `emailAndPassword.password: { hash, verify }`, from one shared test-only helper (e.g.
   `src/test-password.ts`, not exported from the package). It must still tell a right password from a wrong one
   (e.g. a fast salted SHA-256, compared with `timingSafeEqual`), so every test checks the same thing as before.
2. Don't change `options.ts`, `server.ts`, `sign-in-lockout.ts` or any production hashing: production keeps Better
   Auth's scrypt. The `*.db.test.ts` files (run in CI `db`, sequential, not flaky) may stay as they are.
3. Don't raise `testTimeout`, and don't remove or weaken any assertion or attempt count: the lockout tests still make
   5 real failed attempts through the handler.

## Out of scope
- Production password hashing parameters.
- The jsdom tests and other packages.

## Acceptance criteria
- [ ] Reproduction recorded before the fix (timings of the four files, idle and under CPU load).
- [ ] `packages/auth` unit tests: same test count (105) and the same assertions; no `testTimeout`/timeout argument added.
- [ ] After the fix, no test in the four files takes over 250 ms under the same CPU load as the reproduction, and the
      whole `pnpm --filter @repo/auth test` run is faster (before/after durations in the Progress log).
- [ ] The test hasher still rejects a wrong password (the existing 401 and lockout assertions prove it).
- [ ] Production code in `packages/auth/src` (non-test files) is unchanged: `git diff origin/main --stat` lists only
      test files, the helper, docs.
- [ ] lint and typecheck pass; CI `verify` passes.

## Test plan
- Reproduction (the bug pipeline's "red" step): a timeout can't be made red deterministically without changing
  `testTimeout`, so the red evidence is the recorded timings of the four files, idle and under CPU load, before the fix.
- Green: the same 105 tests pass with the test hasher, and the per-test timings under the same load meet the 250 ms bound.

## Open questions
- None.

## Progress log
- 2026-12-18 – Planner: READY (root-cause count corrected to 11 hashes, Test plan added). Started in lane 4, branch `fix/flaky-lockout-test`. Timings are taken on local Node 23.6 (owner: no other Node installed); CI `verify` on Node 22 is the real check.
- 2026-12-18 – Spec-writer (red, timings; no new test: a timeout can't be made red deterministically and a wall-clock or which-hasher assertion would be flaky or trivia): `cd packages/auth && npx vitest run --reporter verbose src/sign-in-lockout.test.ts src/field-checks.test.ts src/sign-in-language.test.ts src/auth-events.test.ts`, local Node 23.6, 8 cores, 50 tests pass. **Idle** (2 runs): Duration 4.57 s / 4.42 s (tests 6.56 s / 6.55 s); per-file test time sign-in-lockout 3.56/3.60 s, sign-in-language 1.36/1.36 s, field-checks 1.14/1.13 s, auth-events 0.49/0.45 s; slowest `resets the count on a successful sign-in before the limit` 818/805 ms, `answers an email without an account…` 808/801 ms, `lets the right password in again 15 minutes…` 544/546 ms, `refuses the right password after 5 wrong ones…` 514/518 ms, field-checks `answers a locked email with the lockout…` 466/467 ms. **Loaded**: Duration 10.27 s (tests 14.96 s); per-file sign-in-lockout 7.88 s, sign-in-language 3.48 s, field-checks 2.68 s, auth-events 0.91 s; slowest `resets the count…` 1825 ms, `answers an email without an account…` 1582 ms, `lets the right password in again…` 1387 ms, `answers a locked email…` 1128 ms, `refuses the right password after 5 wrong ones…` 1076 ms, `leaves other paths alone` 1010 ms, `counts the same email in another case` 1003 ms; every Better Auth test is over 250 ms except two field-checks tests (181/199 ms) and `logs a failed sign-up…` (13 ms). **Load recipe:** start 14 `yes > /dev/null &` in the background and record each `$!`, wait 2 s, run the command above, then `kill` each recorded PID one by one (in zsh a `kill $PIDS` string doesn't word-split, so use a loop or an array), and check that `pgrep -x yes` prints nothing.

## Parking lot
