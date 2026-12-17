"use client";

import { authClient } from "@repo/auth/client";
import { safeNext } from "@repo/auth/redirect";
import { useState, type FormEvent } from "react";

import type { AuthErrorKeys } from "./auth-error-key";
import { SignupFields } from "./auth-form-fields";
import { NO_ERRORS, submitAuth } from "./submit-auth";

export function SignupForm({ next }: { next?: string }) {
  const [errors, setErrors] = useState<AuthErrorKeys>(NO_ERRORS);
  const [pending, setPending] = useState(false);

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setPending(true);
    const form = new FormData(event.currentTarget);
    const send = () =>
      authClient.signUp.email({
        name: String(form.get("name")),
        email: String(form.get("email")),
        password: String(form.get("password")),
      });

    if (!(await submitAuth("signup", send, setErrors))) {
      setPending(false);
      return;
    }
    window.location.assign(safeNext(next, "/dashboard"));
  }

  return <SignupFields errors={errors} pending={pending} onSubmit={onSubmit} />;
}
