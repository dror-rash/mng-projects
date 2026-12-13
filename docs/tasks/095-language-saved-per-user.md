# Task 095: Each user's language is saved

- **Status:** done
- **Type:** feature
- **Milestone:** M14 Hebrew and English
- **Zone / package:** `packages/db`, `packages/i18n`, `packages/auth`, `packages/ui`, `apps/dashboard`, `e2e`
- **Feature file:** `docs/features/language.feature` (`@task:095`); the leak suite `docs/features/partner-access.feature` (`@task:095`)
- **Depends on:** task 094; ADR-0011

## Why
"Each user can switch" (owner, 2026-11-11): a user who chose Hebrew on their phone should get Hebrew on the office computer too, without choosing again.

## Scope
- **Migration (one):** `user_preference` (`user_id` primary key → `user.id` on delete cascade, `locale` text with a check on `('en','he')`, `updated_at`).
  - RLS: a person selects, inserts and updates only their own row (`user_id = current_setting('app.user_id')`); no delete grant.
  - Pinned in `infra/scripts/rls-pins.mjs`.
- **Switching while signed in** saves the choice (upsert inside `withAccess`) as well as setting the cookie. Without a session the language action only sets the cookie and saves nothing (today the switch is shown only on signed-in dashboard pages).
- **Signing in** (shell, after a successful login) always overwrites the `locale` cookie: with the saved preference when there is one, otherwise with the browser's language (Accept-Language), never the previous person's cookie. Either value goes through `parseLocale`. Nothing is saved until the user switches.
- **Signing up** saves nothing (parked, see Parking lot).
- **Logging out** keeps the cookie, so the login page stays in the user's language.

## Out of scope
- A profile or settings page (the switch in the header is the setting).
- A workspace-wide default language.
- Saving the language at sign-up (parked, owner 2026-12-13).

## Acceptance criteria
- [ ] A user who chose עברית gets Hebrew after logging in from another browser. ("My language follows me to another browser")
- [ ] A user who never chose gets the browser's language after logging in. ("Without a saved choice, the browser's language stays")
- [ ] Two users on one browser each get their own language at login: the saved choice, or the browser's language without one, never the previous person's cookie. ("Each person gets their own language on a shared computer")
- [ ] Without a session, the language action sets only the cookie and saves nothing. (Unit test on the action; the switch is shown only on signed-in pages, so there is no scenario.)
- [ ] Nobody can read or change another user's preference (DB test: RLS on `user_preference`).
- [ ] A partner's user who chooses עברית doesn't change the language another user of the workspace gets at login. (partner-access.feature: "My language choice doesn't become the admin's")

## Security notes
- New table with personal data (a language choice); RLS by the current user only, no access-function change.
- The login hook touches `packages/auth` or the shell's auth flow, so the `security-reviewer` runs.
- The post-login redirect must still go through `safeNext`.
- A grants test: `app_user` has no delete and no access to other rows.
- The cookie value set at login (from the database or from Accept-Language) is always parsed with `parseLocale`.

## Approach (brief)
- DB test first (RLS: own row only), then the read and the upsert as helpers in `@repo/db` (`savedLocale`, `saveLocale`, used inside `withAccess`), so `@repo/i18n` needs no database.
- Sign-in: a Better Auth plugin in `packages/auth` (`signInLanguage()`, an `after` hook on `/sign-in/email`, added in `authOptions`) reads the preference through `withAccess(user.id, …)` and sets the cookie in the sign-in response itself, so a failed follow-up request can't leave the previous person's cookie. The login form's redirect is unchanged and still goes through `safeNext`.

## Test plan
- **Acceptance:** `language.feature` `@task:095`; the leak suite `partner-access.feature` `@task:095` (one scenario: a Northwind user chooses עברית, then the admin signs in and gets English).
- **New steps:**
  - `I log in from another browser` (same account): clears this context's cookies and logs in on the same page, rather than opening a new context, because the scenario's Then steps read `page`. With no cookies it has no session and no `locale` cookie, like another browser, and it sends the same Accept-Language (English);
  - `the teammate logs in on this browser` (my page, the teammate's email and password). The teammate comes from the existing `a teammate joins with the invite link`, which then has to keep the teammate's credentials in `state`;
  - `the admin's page is left to right` (partner-access): the `dir` of the admin's page from `pageOf`, like `the page is left to right`. The admin signs in on first use, after my choice, so the sign-in hook runs for them then.
- **DB:** `user-preference.db.test.ts`.
- **Unit:** the choose-on-sign-in rule (saved choice, else Accept-Language, through `parseLocale`); the language action without a session saves nothing.

## Open questions
None open.

Resolved (owner, 2026-12-13):
1. **Does a saved choice override a different cookie on a shared computer?** Yes. At login the saved choice wins; someone with no saved choice gets their browser's language (Accept-Language), not the previous person's cookie. Login always overwrites the `locale` cookie, parsed with `parseLocale`.
2. **What does sign-up do?** Sign-up should default to the browser's language, but saving it at sign-up is parked (out of 095). Until then sign-up saves nothing.

## Progress log
- 2026-11-11 – Drafted with `language.feature` (`@wip`).
- 2026-12-13 – Owner answers: browser language at login without a saved choice; sign-up save parked. Scope, criteria and the shared-computer scenario updated (teammate added through the invite link).
- 2026-12-13 – Started in lane 1 (`feat/language-saved-per-user`).
- 2026-12-13 – Red: `@task:095` scenarios un-`@wip`ed with their steps; `user-preference.db.test.ts`; unit tests for `localeAtSignIn` (`@repo/i18n`) and `chooseLanguageAction` without a session (`apps/dashboard/features/language/actions.test.ts`).
- 2026-12-13 – "Without a saved choice, the browser's language stays" now waits for the dashboard (`Then I am on the dashboard`) before the right-to-left check, which could otherwise pass on the login page before the redirect.
- 2026-12-13 – Green: migration 0047 `user_preference` (own-row RLS, no delete, updates only `locale`/`updated_at`; pinned in `rls-pins.mjs`), `saveLocale`/`savedLocale` in `@repo/db`, `localeAtSignIn` in `@repo/i18n`, `chooseLanguageAction` wired to the switch through `LanguageSwitch`'s new `save`, and the `signInLanguage()` Better Auth plugin (after `/sign-in/email`) that sets the cookie in the sign-in response. The login form is unchanged (its redirect still goes through `safeNext`).
- 2026-12-13 – Review fix round 1. TDD order: the tests I added beyond the red set were committed together with their code, with no red run first: `user-preference-helpers.db.test.ts` (db275f8), the two `LanguageSwitch` tests (aa3b41c) and `sign-in-language.test.ts` (0d51246). History is not rewritten; LESSONS.md has the rule. The fix round's new sign-in warning test was committed red first (06549fa). Also: the old switch test waits for the reload, the sign-in fallback warns (no personal data), `localeCookie` builds from `LOCALE_COOKIE_OPTIONS`, the no-user DB test checks writes too, and SEC-62 is in the register (the language action has no rate limit).
- 2026-12-13 – Leak suite (access auditor's note): one `@wip` scenario in `partner-access.feature`, "My language choice doesn't become the admin's". Not added: an outline over partner, worker and auditor (the preference and its RLS are by user only, nothing depends on role; one partner run covers the app's save and sign-in path); "the action can't be pointed at another user" (the action takes only the choice, with no id to tamper with in a form; the user is the session's); "a forged value is never saved" (not a cross-user case; `parseLocale` and action unit tests and the DB check constraint cover it).
- 2026-12-13 – QA PASS (lane 1): all 410 e2e scenarios pass (the first full run's 177 load timeouts passed on a serial rerun), DB 208/208. Merged origin/main (SEC-61 taken by task 131, so this task's gap is SEC-62). In review.
- 2026-12-13 – Done: PR #158 merged (verify, e2e and security green in CI).

## Parking lot
- Other per-user preferences (theme) in the same table.
- Save the language at sign-up. When picked up, the default is the browser's language (Accept-Language) (owner, 2026-12-13).
