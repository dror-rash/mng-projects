import {
  type AuthField,
  INVALID_EMAIL,
  INVALID_EMAIL_OR_PASSWORD,
  INVALID_FIELDS,
  NAME_REQUIRED,
  PASSWORD_REQUIRED,
  PASSWORD_TOO_LONG,
  PASSWORD_TOO_SHORT,
  SIGN_IN_LOCKED,
  USER_ALREADY_EXISTS_USE_ANOTHER_EMAIL,
} from "@repo/auth/error-codes";

/** Which form asked: its fallback message differs. */
export type AuthForm = "login" | "signup";

/** A full key in the `authErrors` namespace of the shell's catalogue. */
export type AuthErrorKey =
  | "authErrors.emailInvalid"
  | "authErrors.nameRequired"
  | "authErrors.passwordTooShort"
  | "authErrors.passwordTooLong"
  | "authErrors.passwordRequired"
  | "authErrors.emailTaken"
  | "authErrors.invalidCredentials"
  | "authErrors.locked"
  | "authErrors.tooManyRequests"
  | "authErrors.loginFailed"
  | "authErrors.signupFailed";

const KEYS: Record<string, AuthErrorKey> = {
  [INVALID_EMAIL]: "authErrors.emailInvalid",
  [NAME_REQUIRED]: "authErrors.nameRequired",
  [PASSWORD_TOO_SHORT]: "authErrors.passwordTooShort",
  [PASSWORD_TOO_LONG]: "authErrors.passwordTooLong",
  [PASSWORD_REQUIRED]: "authErrors.passwordRequired",
  [USER_ALREADY_EXISTS_USE_ANOTHER_EMAIL]: "authErrors.emailTaken",
  [INVALID_EMAIL_OR_PASSWORD]: "authErrors.invalidCredentials",
  [SIGN_IN_LOCKED]: "authErrors.locked",
};

/** Better Auth's own codes that belong to one field (it sends one at a time). */
const FIELD_OF: Record<string, AuthField> = {
  [INVALID_EMAIL]: "email",
  [PASSWORD_TOO_SHORT]: "password",
  [PASSWORD_TOO_LONG]: "password",
  [USER_ALREADY_EXISTS_USE_ANOTHER_EMAIL]: "email",
};

const FIELDS: readonly AuthField[] = ["name", "email", "password"];

/** The catalogue key for a sign-in or sign-up error code (task 097); the form's fallback for anything else. */
export function authErrorKey(code: string | undefined, form: AuthForm): AuthErrorKey {
  if (code !== undefined && Object.hasOwn(KEYS, code)) return KEYS[code]!;
  return form === "login" ? "authErrors.loginFailed" : "authErrors.signupFailed";
}

/** What the auth client hands back on failure: Better Auth's body spread over the status. */
export type AuthClientError = { code?: string; status: number; message?: string; fields?: unknown };

export type AuthErrorKeys = { form?: AuthErrorKey; fields: Partial<Record<AuthField, AuthErrorKey>> };

/**
 * The keys a form shows for `error`: one per bad field (ours, INVALID_FIELDS, or one of Better Auth's field
 * codes), otherwise one for the form. A 429 without a code is the per-address rate limit. Never `error.message`.
 */
export function authErrors(error: AuthClientError, form: AuthForm): AuthErrorKeys {
  const { code } = error;
  if (code === INVALID_FIELDS) {
    const named = (error.fields ?? {}) as Record<string, unknown>;
    const fields: AuthErrorKeys["fields"] = {};
    let unknown = false;
    for (const field of FIELDS) {
      const fieldCode = named[field];
      if (typeof fieldCode !== "string") continue;
      // A field code we don't know gets the form's fallback, not a misleading message under the field.
      if (Object.hasOwn(KEYS, fieldCode)) fields[field] = authErrorKey(fieldCode, form);
      else unknown = true;
    }
    const none = Object.keys(fields).length === 0;
    return unknown || none ? { form: authErrorKey(undefined, form), fields } : { fields };
  }
  if (code !== undefined && Object.hasOwn(FIELD_OF, code)) return { fields: { [FIELD_OF[code]!]: authErrorKey(code, form) } };
  if (code === undefined && error.status === 429) return { form: "authErrors.tooManyRequests", fields: {} };
  return { form: authErrorKey(code, form), fields: {} };
}
