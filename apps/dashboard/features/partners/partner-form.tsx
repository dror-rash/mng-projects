"use client";

import { Button } from "@repo/ui/button";
import { FieldError } from "@repo/ui/field-error";
import { Input } from "@repo/ui/input";
import Link from "next/link";
import { useTranslations } from "next-intl";
import { useActionState } from "react";

import type { FormState } from "@/features/forms/form-state";
import { useErrorText } from "@/features/forms/use-error-text";

import { createPartnerAction } from "./actions";
import { PARTNER_NAME_MAX_LENGTH } from "./partner-name";

/** Creates a partner company in `workspaceId` (the workspace this page shows). Its text: the `partnerForm` messages. */
export function PartnerForm({ workspaceId }: { workspaceId: string }) {
  const [state, formAction, pending] = useActionState<FormState, FormData>(createPartnerAction, {});
  const t = useTranslations("partnerForm");
  // The action answers with a catalogue key (ADR-0011).
  const error = useErrorText()(state.error, state.errorValues);
  const nameError = state.field === "name" ? error : undefined;

  return (
    <form action={formAction} className="space-y-4">
      <input type="hidden" name="workspaceId" value={workspaceId} />
      <FieldError message={state.field ? undefined : error} />
      <div className="space-y-1">
        <label htmlFor="name" className="text-sm font-medium">{t("name")}</label>
        <Input
          id="name"
          name="name"
          required
          maxLength={PARTNER_NAME_MAX_LENGTH}
          defaultValue={state.values?.name ?? ""}
          {...(nameError ? { "aria-invalid": true, "aria-describedby": "name-error" } : {})}
        />
        <FieldError id="name-error" message={nameError} />
      </div>
      <div className="flex gap-2">
        <Button type="submit" disabled={pending}>{t("create")}</Button>
        <Button asChild variant="ghost">
          <Link href="/partners">{t("cancel")}</Link>
        </Button>
      </div>
    </form>
  );
}
