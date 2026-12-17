# Task 097: Translate login and sign-up

- **Status:** done (PR #178)
- **Type:** feature
- **Milestone:** M14 Hebrew and English
- **Zone / package:** `apps/shell`, `packages/auth` (`SignOutButton` text only), `packages/ui`, `e2e`
- **Feature file:** `docs/features/language.feature` (`@task:097`)
- **Security review:** yes (`security-reviewer`: a new Better Auth plugin on `/sign-in/email` and `/sign-up/email`, and the auth error text); no `access-auditor` (no data, RLS or actions) and no infra
- **Depends on:** tasks 094, 135 (logical CSS lint rule) and 136 (dates by language); task 096 (font, `dir="auto"`) can run alongside (split 2026-12-14)

## Why
The first screens a Hebrew-speaking user meets are the login and sign-up pages.

## Scope
- **Shell pages:**
  - login, sign-up and the not-found page: their headings, labels, buttons, links and helper text;
  - the inline field errors and the auth errors as the user sees them: "Invalid email or password", the lockout message ("Too many failed sign-ins. Try again in 15 minutes.", task 090), "Enter a valid email address", the password length message;
  - the login and sign-up forms get `noValidate`, so the browser's own bubbles never show and every error comes from our catalogue, in English and Hebrew;
  - the errors come from the server: the form still POSTs, Better Auth error codes plus our own server-side checks (empty name, empty or invalid email, password shorter than 8 characters) are mapped to catalogue keys, never shown raw;
  - one error per invalid or empty field, each shown as an alert by its field; the auth errors ("Invalid email or password", the lockout message) stay one message for the form.
- **`SignOutButton`** ("Log out" התנתקות).
- **The language switch on the login and sign-up pages** (moved from task 094 on 2026-11-13): `LanguageSwitch` from `packages/ui`, placed at the top end of both pages (the shell has no header or theme toggle); it sets the `locale` cookie and refreshes, like the dashboard's.
- **Messages** in `apps/shell/messages/{en,he}.json` and `packages/ui/messages/…`; the parity test passes.

## Out of scope
- Email texts (no email yet).
- Dashboard pages (098–100).

## Acceptance criteria
- [ ] In Hebrew the login page reads "ברוכים השבים" with Hebrew labels, and a wrong password shows "אימייל או סיסמה שגויים". ("The login page in Hebrew")
- [ ] In Hebrew the sign-up page is Hebrew and an invalid email shows "יש להזין כתובת אימייל תקינה". ("The sign-up page in Hebrew")
- [ ] In English an invalid email on the sign-up page shows "Enter a valid email address" from our catalogue, not the browser's bubble (the forms have `noValidate`). ("An invalid email on the sign-up page")
- [ ] Each invalid or empty field shows its own error (name, email, password length), mapped on the server from Better Auth's codes and our own checks. (Unit: `auth-error-key.test.ts` and the server-side checks; the two sign-up scenarios above.)
- [ ] The lockout message is a catalogue key in English and Hebrew; in English it reads as today. (The task 090 scenarios in `authentication.feature`, unchanged; unit: the error map.)
- [ ] Every existing shell scenario passes unchanged in English.

## Security notes
- Auth error mapping must not reveal more than today: the same message for an unknown email and a wrong password.
- Touches the shell's auth pages and maybe `packages/auth`, so the `security-reviewer` runs.

## Approach (brief)
**Server-side checks: a Better Auth plugin, not a shell route.** The forms keep calling `authClient.signIn.email` / `signUp.email` (the fetch POST to `/api/auth/...` that `I press` waits for); no shell route or server action wraps them, so the cookies, `nextCookies`, the lockout, `signInLanguage` and `authEvents` keep running as today.
- `packages/auth/src/error-codes.ts` (new export `@repo/auth/error-codes`, no imports, safe in client code): `MIN_PASSWORD_LENGTH = 8`, `MAX_PASSWORD_LENGTH = 128` (both now set explicitly in `authOptions.emailAndPassword`), our codes `INVALID_FIELDS`, `NAME_REQUIRED`, `PASSWORD_REQUIRED`, `SIGN_IN_LOCKED`, and the Better Auth codes we reuse (`INVALID_EMAIL`, `PASSWORD_TOO_SHORT`, `PASSWORD_TOO_LONG`, `INVALID_EMAIL_OR_PASSWORD`, `USER_ALREADY_EXISTS_USE_ANOTHER_EMAIL`).
- `packages/auth/src/field-checks.ts`: a pure `fieldErrors(path, body)` and the plugin `authFieldChecks()`, a `before` hook on `/sign-up/email` and `/sign-in/email` that throws `APIError("BAD_REQUEST", { code: "INVALID_FIELDS", message: "Check the fields", fields: { name?, email?, password? } })`, one code per bad field, all at once. Sign-up: name empty after trim → `NAME_REQUIRED`; email empty or not `local@domain.tld` → `INVALID_EMAIL`; password shorter than `MIN_PASSWORD_LENGTH` (empty included) → `PASSWORD_TOO_SHORT`, longer than the max → `PASSWORD_TOO_LONG`. Sign-in: email as above, password empty → `PASSWORD_REQUIRED` (no length rule at sign-in: it would tell a guesser the policy and lock no one out). Non-string or missing fields count as empty. The email test is deliberately looser than Better Auth's `z.email()`, never stricter (no new `zod` dependency): anything we pass that Better Auth refuses still comes back as its own `INVALID_EMAIL`, which maps to the same field.
- **Order in `authOptions.plugins`:** `[signInLockout(), authFieldChecks(), signInLanguage(), authEvents()]`. The lockout's `before` hook runs first, so every attempt is counted exactly as today (an invalid email or empty password still counts) and a locked email always answers with the lockout message, whatever the fields. Field checks look only at the request body, never at accounts, so unknown email and wrong password still get the one `INVALID_EMAIL_OR_PASSWORD`. Sign-up's existing "User already exists" answer is unchanged (not new exposure; per-address rate limit as today).
- `signInLockout` gets `code: SIGN_IN_LOCKED` next to its unchanged English `LOCKED_MESSAGE` (the task 090 e2e step reads `.message` from the API).

**Codes to keys (shell).** `apps/shell/features/auth/auth-error-key.ts`, pure, unit-tested in `auth-error-key.test.ts`:
- `authErrorKey(code, form)` → a full catalogue key (lane 2's convention, task 098: servers hand back keys or codes, never English, and the client translates full keys): `INVALID_EMAIL` → `authErrors.emailInvalid`, `NAME_REQUIRED` → `authErrors.nameRequired`, `PASSWORD_TOO_SHORT` → `authErrors.passwordTooShort` (ICU `{min}`), `PASSWORD_TOO_LONG` → `authErrors.passwordTooLong` (`{max}`), `PASSWORD_REQUIRED` → `authErrors.passwordRequired`, `USER_ALREADY_EXISTS_USE_ANOTHER_EMAIL` → `authErrors.emailTaken`, `INVALID_EMAIL_OR_PASSWORD` → `authErrors.invalidCredentials`, `SIGN_IN_LOCKED` → `authErrors.locked`; anything else → `authErrors.loginFailed` / `authErrors.signupFailed` by form.
- `authErrors(error, form)` → `{ form?: key, fields: { name?, email?, password? } }` from the client's error object (`code`, `status`, `fields`): `INVALID_FIELDS` spreads `fields`; a single Better Auth field code (`INVALID_EMAIL`, `PASSWORD_TOO_*`, `USER_ALREADY_EXISTS…`) goes to its field; a 429 without a code (Better Auth's per-address rate limit) → `authErrors.tooManyRequests`. `error.message` is never shown.
- One `authErrors` namespace (not `login.errors` / `signup.errors`) because both forms share one map and most codes. English values are today's texts word for word: "Invalid email or password", "Too many failed sign-ins. Try again in 15 minutes.", "User already exists. Use another email.", "Too many requests. Please try again later.", "Could not log in. Try again.", "Could not create the account. Try again."; the owner's new ones "Enter a name", "Enter a valid email address", "Password must be at least {min} characters"; new: "Enter your password", "Password must be at most {max} characters".

**Forms and pages (shell).**
- Client forms use `useTranslations()` with full keys, under a shell `ClientMessages` (`apps/shell/features/language/client-messages.tsx`, the same API as lane 2's dashboard one; zones never import each other) passing `login`/`signup` plus `authErrors`. Namespaces: `login`, `signup`, `authErrors`, `notFound`.
- Forms get `noValidate`; inputs keep `type="email"`, `autoComplete`, `required` (for assistive tech) and lose `minLength`. No client-side pre-check that skips the POST. Each field error is a `FieldError` (`@repo/ui/field-error`, role=alert) under its input, with `aria-invalid` and `aria-describedby`; the form error stays one alert above the button. A new submit clears all errors.
- Pages: login description and footer, sign-up heading, labels, buttons and footer move to keys (server `getTranslations`). New `apps/shell/app/not-found.tsx` (today Next's built-in page): English keeps Next's words ("404", "This page could not be found.", which `form-templates.feature` expects in the dashboard zone), Hebrew from `notFound`.
- `LanguageSwitch` at the top end of both pages: a `flex justify-end` row above the card (logical classes), `locale` from `getLocale()` through `parseLocale`, `label` from `getTranslations("ui.languageSwitch")("label")`, no `save` (signed out; the cookie and reload as in the dashboard).
- `SignOutButton` takes a required `label` prop (like `LanguageSwitch`'s): the dashboard's `AppSidebar` passes `menu.logOut` ("Log out" / "התנתקות") through `SidebarMenu`'s `labels`; `example-zone` (no catalogue) passes "Log out". `packages/auth` gets no catalogue of its own.

**E2E.** The shared login steps (`I log in with my email and password`, `I log in with the wrong password`, `logInOnce` and its "enabled" wait) find the fields by label in either language with exact regexes kept in `auth.steps.ts` (`/^(Email|אימייל)$/`, `/^(Password|סיסמה)$/`, button `/^(Log in|התחברות)$/`); in English they match exactly what they match today, and labels are still what is tested. The Hebrew words must equal the catalogue's (the scenarios use "אימייל" and "יצירת חשבון"). `I sign up with a new account` stays English. `I fill in` / `I press` / `I see the error` need no change: field errors are role=alert.

**Docs.** `ARCHITECTURE.md`: the `packages/auth` row (`authFieldChecks()`, `./error-codes`, the plugin order) and, under "Keys, not text", an "Auth errors" line (codes from `@repo/auth/error-codes`, `authErrorKey` in the shell, `authErrors` namespace). Lane 2 edits the same bullet: add ours as its own sub-bullet and rebase onto 098 if it merges first.

**Risks.**
- Plugin `before` hooks must run in array order; a unit test (memory adapter, like `sign-in-lockout.test.ts`) proves a locked email with an empty password still gets `SIGN_IN_LOCKED`, an invalid-email sign-in is still counted, and that the `INVALID_FIELDS` response body carries `fields` (Better Auth's `APIError` passes the body through; better-fetch spreads it into `error`).
- Merge conflicts with lane 2 in `docs/ARCHITECTURE.md` and `apps/dashboard/messages/*.json` (`menu.logOut` only) and in the `ClientMessages` pattern; keep the dashboard change to the one key.
- New English strings ("Enter your password", "Password must be at most …") and all Hebrew wording go to the owner on the preview.

**For the spec-writer and implementer:** the shared step `I log in with the wrong password` (and `... {int} times`, `I log in with my email and password`) finds its fields by the English labels "Email", "Password" and the "Log in" button. The Hebrew login scenario uses it, so the step must find its fields in both languages (by label in either language, as above), without changing what the English scenarios do. The shared `I press` step waits for a POST, which is why the errors come from the server and not from client-only validation.

## Test plan
- **Acceptance:** `language.feature` `@task:097`, reusing the login steps.
- **Unit:** `auth-error-key.test.ts` (every code, `INVALID_FIELDS`, 429, unknown → fallback, never the message); `field-checks.test.ts` (`fieldErrors` per path and field; the plugin order with the lockout); the two forms render per-field and form alerts from an error (mocked `authClient`); `SignOutButton` shows its label; parity.

## Decisions
Answered by the owner on 2026-12-17 (all recommendations accepted):
1. **Browser validation:** the login and sign-up forms get `noValidate`, so the invalid-email and password-length errors come from our catalogue, in English and Hebrew.
2. **Where the errors come from:** the server. Better Auth error codes, plus our own server-side checks, are mapped to catalogue keys. This keeps the POST that the shared `I press` step waits for.
3. **How many errors:** one per invalid or empty field.
4. **English scenario:** a matching English one: on sign-up, an invalid email shows "Enter a valid email address".
5. **Lockout message:** in scope (task 090 is done).
6. **Wording:** Hebrew defaults "ברוכים השבים", "אימייל או סיסמה שגויים", "יש להזין כתובת אימייל תקינה"; the other Hebrew texts (including the lockout message) are the implementer's defaults. The owner reviews all Hebrew wording on the preview. English defaults for the per-field errors follow the existing catalogue: "Enter a name", "Enter a valid email address" (empty or invalid), "Password must be at least 8 characters"; the existing English texts stay as they are.

## Progress log
- 2026-11-11 – Drafted with `language.feature` (`@wip`).
- 2026-11-13 – Scope: the shell's language switch moved here from task 094. No scenario chooses the language on the login page yet; Storybook covers the switch.
- 2026-12-17 – Started in lane 1 (`feat/translate-login-and-sign-up`).
- 2026-12-17 – Owner answered the open questions (see Decisions): `noValidate`, server-side error mapping, one error per field, an English invalid-email scenario, the lockout message in scope. Scope, acceptance criteria and `language.feature` updated.
- 2026-12-17 – Spec-writer: `@wip` removed from the three `@task:097` scenarios; the shared login steps (`I log in with my email and password`, `I log in with the wrong password`, `logInOnce`) find "Email"/"אימייל", "Password"/"סיסמה" and "Log in"/"התחברות" by exact label in either language. Red run: the Hebrew login error is missing, the sign-up page has no "אימייל" label, and the English sign-up form is stopped by the browser's own validation (no `noValidate`, so no POST).
- 2026-12-17 – Implementer: `authFieldChecks()` and `@repo/auth/error-codes` (lockout now also sends `SIGN_IN_LOCKED`), `authErrorKey`/`authErrors` in the shell, translated login, sign-up and not-found pages with `noValidate`, per-field `FieldError`s (`TextField` in `packages/ui`) and the language switch, `SignOutButton` `label` (dashboard `menu.logOut`). The shared `I log out`, `the teammate logs out` and the shared-computer log-in steps now find their buttons and fields in either language (the Hebrew dashboard's "התנתקות"). The forms render `LoginFields` / `SignupFields` (unit tested rendered to HTML in Node with the real catalogues: per-field errors, `{min}`/`{max}`, Hebrew) and submit through `submitAuth` (clears old errors before sending; unit tested). No component test with a mocked `authClient`: the shell has no DOM test setup and adding one would change the lockfile.
- 2026-12-17 – Fix round 1: `options.test.ts` runs without `DATABASE_URL`; field-check refusals log `auth.<flow>.failed` (status 400, security review AUTH-1); an unknown field code in `INVALID_FIELDS` shows the form's fallback; the field moved to `packages/ui` as `TextField` with stories.
- 2026-12-17 – Done: PR #178 merged.

## Parking lot
- Gendered Hebrew forms (the default is plural/neutral wording).
