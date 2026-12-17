# Task 097: Translate login and sign-up

- **Status:** in-progress
- **Milestone:** M14 Hebrew and English
- **Zone / package:** `apps/shell`, `packages/auth` (`SignOutButton` text only), `packages/ui`, `e2e`
- **Feature file:** `docs/features/language.feature` (`@task:097`)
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
Move the strings into keys page by page; the error map is unit tested (`auth-error-key.test.ts`).

**For the spec-writer and implementer:** the shared step `I log in with the wrong password` (and `... {int} times`, `I log in with my email and password`) finds its fields by the English labels "Email", "Password" and the "Log in" button. The Hebrew login scenario uses it, so the step must find its fields in both languages (e.g. by the inputs' `name`/`autocomplete`, or by label in either language), without changing what the English scenarios do. The shared `I press` step waits for a POST, which is why the errors come from the server and not from client-only validation.

## Test plan
- **Acceptance:** `language.feature` `@task:097`, reusing the login steps.
- **Unit:** the error map; parity.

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

## Parking lot
- Gendered Hebrew forms (the default is plural/neutral wording).
