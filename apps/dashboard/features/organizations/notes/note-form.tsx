"use client";

import { Button } from "@repo/ui/button";
import { FieldError } from "@repo/ui/field-error";
import { Textarea } from "@repo/ui/textarea";
import { useTranslations } from "next-intl";
import { useActionState } from "react";

import type { FormState } from "@/features/forms/form-state";
import { useErrorText } from "@/features/forms/use-error-text";

import { addNoteAction } from "./actions";

/** Adds a note to the customer; its text comes from the `noteForm` messages. */
export function NoteForm({ customerId }: { customerId: string }) {
  const [state, formAction, pending] = useActionState<FormState, FormData>(addNoteAction, {});
  const t = useTranslations("noteForm");
  // The action answers with a catalogue key (ADR-0011).
  const error = useErrorText()(state.error, state.errorValues);

  return (
    <form action={formAction} className="space-y-2">
      <input type="hidden" name="customerId" value={customerId} />
      <label htmlFor="note-body" className="text-sm font-medium">{t("label")}</label>
      <Textarea
        id="note-body"
        name="body"
        rows={3}
        placeholder={t("placeholder")}
        defaultValue={state.values?.body ?? ""}
        required
        aria-invalid={error ? true : undefined}
        aria-describedby={error ? "note-body-error" : undefined}
      />
      <FieldError id="note-body-error" message={error} />
      <Button type="submit" size="sm" disabled={pending}>{t("add")}</Button>
    </form>
  );
}
