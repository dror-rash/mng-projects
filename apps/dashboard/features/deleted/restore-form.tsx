"use client";

import { Button } from "@repo/ui/button";
import { FieldError } from "@repo/ui/field-error";
import { useTranslations } from "next-intl";
import { useActionState } from "react";

import type { FormState } from "@/features/forms/form-state";
import { useErrorText } from "@/features/forms/use-error-text";

import { restoreAction } from "./actions";
import type { DeletedKind } from "./deleted-kind";

/**
 * The Restore button of one row on the Deleted page (admins only). It gets only what it posts and shows. Its text
 * comes from the `deleted` messages.
 */
export function RestoreForm({ kind, id, name }: { kind: DeletedKind; id: string; name: string }) {
  const [state, formAction, pending] = useActionState<FormState, FormData>(restoreAction, {});
  const t = useTranslations("deleted");
  // The action answers with a catalogue key (ADR-0011).
  const error = useErrorText()(state.error, state.errorValues);

  return (
    <form action={formAction} className="flex flex-col items-end gap-1">
      <input type="hidden" name="kind" value={kind} />
      <input type="hidden" name="id" value={id} />
      <Button type="submit" variant="outline" size="sm" disabled={pending}>
        {t.rich("restore", { name, hidden: (chunks) => <span className="sr-only">{chunks}</span> })}
      </Button>
      <FieldError message={error} />
    </form>
  );
}
