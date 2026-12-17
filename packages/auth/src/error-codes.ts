/**
 * The codes the sign-in and sign-up answers carry, and the password length rule (task 097). No imports, so client
 * code can use it: the shell maps these codes to catalogue keys and never shows the server's English message.
 */
export const MIN_PASSWORD_LENGTH = 8;
export const MAX_PASSWORD_LENGTH = 128;

/** Ours: one or more fields are invalid (`fields` says which), and the field-level codes only we send. */
export const INVALID_FIELDS = "INVALID_FIELDS";
export const NAME_REQUIRED = "NAME_REQUIRED";
export const PASSWORD_REQUIRED = "PASSWORD_REQUIRED";
/** The sign-in lockout (task 090). */
export const SIGN_IN_LOCKED = "SIGN_IN_LOCKED";

/** Better Auth's own codes that we send too, or map. */
export const INVALID_EMAIL = "INVALID_EMAIL";
export const PASSWORD_TOO_SHORT = "PASSWORD_TOO_SHORT";
export const PASSWORD_TOO_LONG = "PASSWORD_TOO_LONG";
export const INVALID_EMAIL_OR_PASSWORD = "INVALID_EMAIL_OR_PASSWORD";
export const USER_ALREADY_EXISTS_USE_ANOTHER_EMAIL = "USER_ALREADY_EXISTS_USE_ANOTHER_EMAIL";

/** The fields the forms send, and the codes one of them can be refused with. */
export type AuthField = "name" | "email" | "password";
export type FieldCode =
  | typeof NAME_REQUIRED
  | typeof INVALID_EMAIL
  | typeof PASSWORD_REQUIRED
  | typeof PASSWORD_TOO_SHORT
  | typeof PASSWORD_TOO_LONG;
export type FieldErrors = Partial<Record<AuthField, FieldCode>>;
