"use client";

import { Button } from "@repo/ui/button";
import { FieldError } from "@repo/ui/field-error";
import { useTranslations } from "next-intl";
import { useActionState } from "react";

import type { FormState } from "@/features/forms/form-state";
import { useErrorText } from "@/features/forms/use-error-text";

import { makePrimaryContactAction } from "./actions";

/** "Make <name> primary"; its text comes from the `contacts` messages. */
export function MakePrimaryForm({ customerId, contact }: { customerId: string; contact: { id: string; name: string } }) {
  const [state, formAction, pending] = useActionState<FormState, FormData>(makePrimaryContactAction, {});
  const t = useTranslations("contacts");
  const error = useErrorText()(state.error, state.errorValues);

  return (
    <form action={formAction} className="flex flex-col items-end">
      <input type="hidden" name="customerId" value={customerId} />
      <input type="hidden" name="contactId" value={contact.id} />
      <Button type="submit" variant="ghost" size="sm" disabled={pending}>
        {t.rich("makePrimary", { name: contact.name, hidden: (chunks) => <span className="sr-only">{chunks}</span> })}
      </Button>
      <FieldError message={error} />
    </form>
  );
}
