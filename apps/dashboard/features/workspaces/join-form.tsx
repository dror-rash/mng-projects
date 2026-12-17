"use client";

import { Button } from "@repo/ui/button";
import { FieldError } from "@repo/ui/field-error";
import { useTranslations } from "next-intl";
import { useActionState } from "react";

import type { FormState } from "@/features/forms/form-state";
import { useErrorText } from "@/features/forms/use-error-text";

import { joinWorkspaceAction } from "./actions";

/** The token isn't in the form: the action reads it from the invite cookie. Its text: the `invite` messages. */
export function JoinForm() {
  const [state, formAction, pending] = useActionState<FormState, FormData>(joinWorkspaceAction, {});
  const t = useTranslations("invite");
  // The action answers with a catalogue key (ADR-0011).
  const error = useErrorText()(state.error, state.errorValues);

  return (
    <form action={formAction} className="space-y-2">
      <Button type="submit" disabled={pending}>{t("joinButton")}</Button>
      <FieldError message={error} />
    </form>
  );
}
