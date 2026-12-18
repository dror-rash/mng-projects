# Task 143: Fix the flaky sign-in lockout test timeout

- **Status:** done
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
4. The real scrypt path stays covered: `sign-in-lockout.db.test.ts` and `rate-limit.db.test.ts` run the production
   `authOptions` (Better Auth's scrypt) in CI `db` (security AUTH-2), and `options.test.ts` checks that `authOptions`
   sets no `password` hasher, so the test hasher can't reach production (security AUTH-1).

## Out of scope
- Production password hashing parameters.
- The jsdom tests and other packages.

## Acceptance criteria
- [x] Reproduction recorded before the fix (timings of the four files, idle and under CPU load).
- [x] `packages/auth` unit tests: the same 105 tests and assertions, plus the production-hasher guard in
      `options.test.ts` (106); no `testTimeout`/timeout argument added.
- [x] No password hashing in these unit tests; under the load recipe every test in the four files stays well under
      the 5 s timeout (slowest observed 277–316 ms, the first Better Auth call in a file; most tests under 250 ms), and the
      whole `pnpm --filter @repo/auth test` run is faster (before/after durations in the Progress log).
- [x] The test hasher still rejects a wrong password (the existing 401 and lockout assertions prove it).
- [x] Production code in `packages/auth/src` (non-test files) is unchanged: `git diff origin/main --stat` lists only
      test files, the helper, docs.
- [x] lint and typecheck pass.
- [ ] CI `verify` passes.

## Test plan
- Reproduction (the bug pipeline's "red" step): a timeout can't be made red deterministically without changing
  `testTimeout`, so the red evidence is the recorded timings of the four files, idle and under CPU load, before the fix.
- Green: the same 105 tests pass with the test hasher, and the per-test timings under the same load meet the 250 ms bound.

## Open questions
- None.

## Progress log
- 2026-12-18 – Planner: READY (root-cause count corrected to 11 hashes, Test plan added). Started in lane 4, branch `fix/flaky-lockout-test`. Timings are taken on local Node 23.6 (owner: no other Node installed); CI `verify` on Node 22 is the real check.
- 2026-12-18 – Spec-writer (red, timings; no new test: a timeout can't be made red deterministically and a wall-clock or which-hasher assertion would be flaky or trivia): `cd packages/auth && npx vitest run --reporter verbose src/sign-in-lockout.test.ts src/field-checks.test.ts src/sign-in-language.test.ts src/auth-events.test.ts`, local Node 23.6, 8 cores, 50 tests pass. **Idle** (2 runs): Duration 4.57 s / 4.42 s (tests 6.56 s / 6.55 s); per-file test time sign-in-lockout 3.56/3.60 s, sign-in-language 1.36/1.36 s, field-checks 1.14/1.13 s, auth-events 0.49/0.45 s; slowest `resets the count on a successful sign-in before the limit` 818/805 ms, `answers an email without an account…` 808/801 ms, `lets the right password in again 15 minutes…` 544/546 ms, `refuses the right password after 5 wrong ones…` 514/518 ms, field-checks `answers a locked email with the lockout…` 466/467 ms. **Loaded**: Duration 10.27 s (tests 14.96 s); per-file sign-in-lockout 7.88 s, sign-in-language 3.48 s, field-checks 2.68 s, auth-events 0.91 s; slowest `resets the count…` 1825 ms, `answers an email without an account…` 1582 ms, `lets the right password in again…` 1387 ms, `answers a locked email…` 1128 ms, `refuses the right password after 5 wrong ones…` 1076 ms, `leaves other paths alone` 1010 ms, `counts the same email in another case` 1003 ms; every Better Auth test is over 250 ms except two field-checks tests (181/199 ms) and `logs a failed sign-up…` (13 ms). **Load recipe:** start 14 `yes > /dev/null &` in the background and record each `$!`, wait 2 s, run the command above, then `kill` each recorded PID one by one (in zsh a `kill $PIDS` string doesn't word-split, so use a loop or an array), and check that `pgrep -x yes` prints nothing.
- 2026-12-18 – Implementer (green): one test-only helper `src/test-password.ts` (salted SHA-256, `timingSafeEqual`; not in `package.json` exports) passed as `emailAndPassword.password` in the four files; no production file, `testTimeout` or assertion changed. A temporary always-true `verify` fails 10 of the 50 tests, so the 401/lockout assertions still prove a wrong password is rejected. `pnpm --filter @repo/auth test`: 105 pass, Duration 2.86 s / 3.03 s (tests 1.47 s / 1.77 s), was 15.76 s (cold) / 8.99 s (tests 23.63 s / 14.79 s) on the parent commit; lint and typecheck clean. Same command and machine as the reproduction, 50 tests pass. **Idle** (2 runs): Duration 2.84 s / 2.65 s (tests 1.04 s / 1.17 s); per-file test time sign-in-lockout 0.37/0.47 s, sign-in-language 0.20/0.29 s, field-checks 0.30/0.26 s, auth-events 0.16/0.15 s; slowest `refuses the right password after 5 wrong ones…` 163/196 ms, `answers a bad sign-up with every bad field…` 155/177 ms, `sets the saved language over the browser's…` 109/157 ms; `resets the count…` 56 ms / under 56 ms. **Loaded** (same recipe, 3 runs): Duration 4.92 s / 5.11 s / 5.87 s (tests 1.73 s / 1.74 s / 1.73 s); per-file sign-in-lockout 0.72/0.68/0.59 s, sign-in-language 0.40/0.48/0.47 s, field-checks 0.37/0.33/0.54 s, auth-events 0.17/0.21/0.12 s; slowest run 1 `refuses the right password after 5 wrong ones…` **277 ms** (the only test over 250 ms in the three runs), then `resets the count…` 127 ms; run 2 `answers an email without an account…` 188 ms, `resets the count…` 168 ms; run 3 `answers an email without an account…` 215 ms, `answers a bad sign-up…` 179 ms. What is left is not hashing: a probe showed Better Auth's first sign-up plus sign-in in a process takes about 50 ms idle, against about 10 ms once warm (JIT and first use), so the first Better Auth test in each file is the slowest and under 14 busy processes it can go just past 250 ms. That is still about 18 times under the 5 s timeout (before: 1825 ms). It is not hidden with a warm-up `beforeAll`.
- 2026-12-18 – Implementer (fix round 1; reviews had no blockers): security AUTH-1 — `options.test.ts` now checks that `authOptions` sets no `emailAndPassword.password` (production keeps Better Auth's scrypt), built the way its other tests are (stubbed `DATABASE_URL`, LESSONS 097); it fails with `password: testPassword` put in `options.ts` temporarily, passes with it reverted (`options.ts` unchanged). Security AUTH-2 — Approach step 4 names the db tests that still cover the real scrypt path. Reviewer should-fix — the 250 ms criterion is reworded as the orchestrator decided (accepted: 277 ms once, the first Better Auth call in a file). `pnpm --filter @repo/auth test`: 106 pass (Duration 1.74 s); lint and typecheck clean.
- 2026-12-18 – Reviews: reviewer no blockers (1 should-fix, the 250 ms criterion wording: reworded, accepted), 2 nits (helper file name, `split(":")`: left, PR notes); security no Critical/High/Medium, AUTH-1 Low fixed in round 1 (guard test), AUTH-2 Info documented. QA PASS: 106 auth tests, repo lint and typecheck, 3 repeated runs of sign-in-lockout 20/20; loaded run Duration 6.33 s (was 10.27 s), slowest 316 ms (was 1825 ms). In review.
- 2026-12-18 – Done: PR #186 merged with CI green (verify, e2e on all 4 shards, db, security).

## Parking lot
