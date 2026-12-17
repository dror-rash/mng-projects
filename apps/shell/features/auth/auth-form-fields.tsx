"use client";

import { MAX_PASSWORD_LENGTH, MIN_PASSWORD_LENGTH } from "@repo/auth/error-codes";
import { Button } from "@repo/ui/button";
import { TextField } from "@repo/ui/text-field";
import { useTranslations } from "next-intl";
import type { FormEvent } from "react";

import type { AuthErrorKeys } from "./auth-error-key";

type FieldsProps = {
  errors: AuthErrorKeys;
  pending: boolean;
  onSubmit?: (event: FormEvent<HTMLFormElement>) => void;
};

/** Translates an `authErrors` key, with the password length rule's numbers. */
function useAuthMessage() {
  const t = useTranslations();
  return (key: string | undefined) => (key ? t(key, { min: MIN_PASSWORD_LENGTH, max: MAX_PASSWORD_LENGTH }) : undefined);
}

function FormError({ message }: { message: string | undefined }) {
  return message ? <p role="alert" className="text-sm text-destructive">{message}</p> : null;
}

/**
 * The login form as it looks for `errors` (task 097): one error per field, one for the form. noValidate: every
 * error comes from the server, through our catalogue, never the browser's bubble.
 */
export function LoginFields({ errors, pending, onSubmit }: FieldsProps) {
  const t = useTranslations();
  const message = useAuthMessage();
  return (
    <form onSubmit={onSubmit} noValidate className="space-y-4">
      <TextField
        id="email"
        label={t("login.email")}
        type="email"
        autoComplete="email"
        required
        error={message(errors.fields.email)}
      />
      <TextField
        id="password"
        label={t("login.password")}
        type="password"
        autoComplete="current-password"
        required
        error={message(errors.fields.password)}
      />
      <FormError message={message(errors.form)} />
      <Button type="submit" disabled={pending}>{t("login.submit")}</Button>
    </form>
  );
}

/** The sign-up form as it looks for `errors` (task 097), like `LoginFields`. */
export function SignupFields({ errors, pending, onSubmit }: FieldsProps) {
  const t = useTranslations();
  const message = useAuthMessage();
  return (
    <form onSubmit={onSubmit} noValidate className="space-y-4">
      <TextField id="name" label={t("signup.name")} autoComplete="name" required error={message(errors.fields.name)} />
      <TextField
        id="email"
        label={t("signup.email")}
        type="email"
        autoComplete="email"
        required
        error={message(errors.fields.email)}
      />
      <TextField
        id="password"
        label={t("signup.password")}
        type="password"
        autoComplete="new-password"
        required
        error={message(errors.fields.password)}
      />
      <FormError message={message(errors.form)} />
      <Button type="submit" disabled={pending}>{t("signup.submit")}</Button>
    </form>
  );
}
