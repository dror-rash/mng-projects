"use client";

import { authClient } from "@repo/auth/client";
import { MAX_PASSWORD_LENGTH, MIN_PASSWORD_LENGTH } from "@repo/auth/error-codes";
import { safeNext } from "@repo/auth/redirect";
import { Button } from "@repo/ui/button";
import { useTranslations } from "next-intl";
import { useState, type FormEvent } from "react";

import { type AuthErrorKeys, authErrors } from "./auth-error-key";
import { AuthField } from "./auth-field";

const NO_ERRORS: AuthErrorKeys = { fields: {} };

export function SignupForm({ next }: { next?: string }) {
  const t = useTranslations();
  const [errors, setErrors] = useState<AuthErrorKeys>(NO_ERRORS);
  const [pending, setPending] = useState(false);
  const message = (key: string | undefined) =>
    key && t(key, { min: MIN_PASSWORD_LENGTH, max: MAX_PASSWORD_LENGTH });

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setPending(true);
    setErrors(NO_ERRORS);
    const form = new FormData(event.currentTarget);

    const { error } = await authClient.signUp.email({
      name: String(form.get("name")),
      email: String(form.get("email")),
      password: String(form.get("password")),
    });

    if (error) {
      // The server checks the fields (noValidate): its codes become catalogue keys, never its English message.
      setErrors(authErrors(error, "signup"));
      setPending(false);
      return;
    }
    window.location.assign(safeNext(next, "/dashboard"));
  }

  return (
    <form onSubmit={onSubmit} noValidate className="space-y-4">
      <AuthField id="name" label={t("signup.name")} autoComplete="name" required error={message(errors.fields.name)} />
      <AuthField
        id="email"
        label={t("signup.email")}
        type="email"
        autoComplete="email"
        required
        error={message(errors.fields.email)}
      />
      <AuthField
        id="password"
        label={t("signup.password")}
        type="password"
        autoComplete="new-password"
        required
        error={message(errors.fields.password)}
      />
      {errors.form && <p role="alert" className="text-sm text-destructive">{message(errors.form)}</p>}
      <Button type="submit" disabled={pending}>{t("signup.submit")}</Button>
    </form>
  );
}
