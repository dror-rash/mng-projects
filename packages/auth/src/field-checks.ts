import type { BetterAuthPlugin } from "better-auth";
import { APIError, createAuthMiddleware } from "better-auth/api";

import { logAuthFailure } from "./auth-events";
import {
  type FieldErrors,
  INVALID_EMAIL,
  INVALID_FIELDS,
  MAX_PASSWORD_LENGTH,
  MIN_PASSWORD_LENGTH,
  NAME_REQUIRED,
  PASSWORD_REQUIRED,
  PASSWORD_TOO_LONG,
  PASSWORD_TOO_SHORT,
} from "./error-codes";

const SIGN_UP_PATH = "/sign-up/email";
const SIGN_IN_PATH = "/sign-in/email";

/**
 * `local@domain.tld`, no spaces. Deliberately looser than Better Auth's own check, never stricter: anything this
 * passes that Better Auth refuses still comes back as its own INVALID_EMAIL, for the same field.
 */
const EMAIL = /^[^\s@]+@[^\s@.]+(\.[^\s@.]+)+$/;

/** A field of the body as a string; missing or non-string counts as empty. */
function text(body: unknown, field: string): string {
  const value = (body as Record<string, unknown> | null | undefined)?.[field];
  return typeof value === "string" ? value : "";
}

/**
 * The bad fields of a sign-up or sign-in body, one code each (task 097); `{}` for any other path. Only the body:
 * never an account, so an unknown email and a wrong password still get Better Auth's one answer. Sign-in has no
 * length rule (it would tell a guesser the policy), only "enter your password".
 */
export function fieldErrors(path: string | undefined, body: unknown): FieldErrors {
  if (path !== SIGN_UP_PATH && path !== SIGN_IN_PATH) return {};
  const errors: FieldErrors = {};
  const signUp = path === SIGN_UP_PATH;
  if (signUp && text(body, "name").trim() === "") errors.name = NAME_REQUIRED;
  if (!EMAIL.test(text(body, "email").trim())) errors.email = INVALID_EMAIL;
  const password = text(body, "password");
  if (signUp && password.length < MIN_PASSWORD_LENGTH) errors.password = PASSWORD_TOO_SHORT;
  else if (signUp && password.length > MAX_PASSWORD_LENGTH) errors.password = PASSWORD_TOO_LONG;
  else if (!signUp && password === "") errors.password = PASSWORD_REQUIRED;
  return errors;
}

/**
 * The Better Auth plugin: before /sign-up/email and /sign-in/email, refuse a body with bad fields (400
 * INVALID_FIELDS, with `fields`), so the forms show one translated error per field. Goes after `signInLockout`
 * in the plugins, so every sign-in attempt is still counted and a locked email still gets the lockout.
 */
export function authFieldChecks() {
  return {
    id: "auth-field-checks",
    hooks: {
      before: [
        {
          matcher: (context: { path?: string }) => context.path === SIGN_UP_PATH || context.path === SIGN_IN_PATH,
          handler: createAuthMiddleware(async (ctx) => {
            const fields = fieldErrors(ctx.path, ctx.body);
            if (Object.keys(fields).length > 0) {
              // Thrown here, the refusal never reaches authEvents' after hook: log it as that would.
              logAuthFailure(ctx.path, 400);
              throw new APIError("BAD_REQUEST", { code: INVALID_FIELDS, message: "Check the fields", fields });
            }
          }),
        },
      ],
    },
  } satisfies BetterAuthPlugin;
}
