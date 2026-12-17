"use client";

import { Button } from "@repo/ui/button";
import { FieldError } from "@repo/ui/field-error";
import { Input } from "@repo/ui/input";
import { useTranslations } from "next-intl";
import { useActionState } from "react";

import type { FormState } from "@/features/forms/form-state";
import { useErrorText } from "@/features/forms/use-error-text";

import { createWorkspaceAction } from "./actions";
import { WORKSPACE_NAME_MAX_LENGTH } from "./workspace-name";

/** Creates a workspace; its text comes from the `workspaceForm` messages. */
export function NewWorkspaceForm() {
  const [state, formAction, pending] = useActionState<FormState, FormData>(createWorkspaceAction, {});
  const t = useTranslations("workspaceForm");
  // The action answers with a catalogue key (ADR-0011).
  const error = useErrorText()(state.error, state.errorValues);

  return (
    <form action={formAction} className="space-y-2">
      <label htmlFor="workspace-name" className="text-sm font-medium">{t("name")}</label>
      <div className="flex items-start gap-2">
        <Input
          id="workspace-name"
          name="name"
          placeholder={t("namePlaceholder")}
          defaultValue={state.values?.name ?? ""}
          maxLength={WORKSPACE_NAME_MAX_LENGTH}
          required
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? "workspace-name-error" : undefined}
        />
        <Button type="submit" disabled={pending}>{t("create")}</Button>
      </div>
      <FieldError id="workspace-name-error" message={error} />
    </form>
  );
}
