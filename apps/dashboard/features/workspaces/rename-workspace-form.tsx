"use client";

import { Button } from "@repo/ui/button";
import { FieldError } from "@repo/ui/field-error";
import { Input } from "@repo/ui/input";
import { useTranslations } from "next-intl";
import { useActionState } from "react";

import type { FormState } from "@/features/forms/form-state";
import { useErrorText } from "@/features/forms/use-error-text";

import { renameWorkspaceAction } from "./settings-actions";
import { WORKSPACE_NAME_MAX_LENGTH } from "./workspace-name";

/** Renames the workspace; its text comes from the `workspaceForm` messages, its errors' from there and `workspaceSettings`. */
export function RenameWorkspaceForm({ workspaceId, name }: { workspaceId: string; name: string }) {
  const [state, formAction, pending] = useActionState<FormState, FormData>(renameWorkspaceAction, {});
  const t = useTranslations("workspaceForm");
  // The action answers with a catalogue key (ADR-0011).
  const error = useErrorText()(state.error, state.errorValues);

  return (
    <form action={formAction} className="space-y-2">
      <input type="hidden" name="workspaceId" value={workspaceId} />
      <label htmlFor="workspace-name" className="text-sm font-medium">{t("name")}</label>
      <div className="flex flex-wrap items-start gap-2">
        <Input
          id="workspace-name"
          name="name"
          className="sm:max-w-sm"
          defaultValue={state.values?.name ?? name}
          maxLength={WORKSPACE_NAME_MAX_LENGTH}
          required
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? "workspace-name-error" : undefined}
        />
        <Button type="submit" disabled={pending}>{t("rename")}</Button>
      </div>
      <FieldError id="workspace-name-error" message={error} />
    </form>
  );
}
