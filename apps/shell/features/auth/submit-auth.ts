import { type AuthClientError, type AuthErrorKeys, type AuthForm, authErrors } from "./auth-error-key";

export const NO_ERRORS: AuthErrorKeys = { fields: {} };

/**
 * One login or sign-up submit (task 097): clears the old errors, sends, and shows the answer's errors as catalogue
 * keys (the server checks the fields; the forms have noValidate). True when it succeeded.
 */
export async function submitAuth(
  form: AuthForm,
  send: () => Promise<{ error: AuthClientError | null }>,
  show: (errors: AuthErrorKeys) => void,
): Promise<boolean> {
  show(NO_ERRORS);
  const { error } = await send();
  if (!error) return true;
  show(authErrors(error, form));
  return false;
}
