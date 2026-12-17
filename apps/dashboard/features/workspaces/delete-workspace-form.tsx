"use client";

import { ConfirmByName } from "@repo/ui/confirm-by-name";
import { useTranslations } from "next-intl";
import { useActionState } from "react";

import type { FormState } from "@/features/forms/form-state";
import { useErrorText } from "@/features/forms/use-error-text";

import { deleteWorkspaceAction } from "./settings-actions";

/** Deletes the workspace once its name is typed; its text comes from the `workspaceSettings` messages. */
export function DeleteWorkspaceForm({ workspaceId, name }: { workspaceId: string; name: string }) {
  const [state, formAction, pending] = useActionState<FormState, FormData>(deleteWorkspaceAction, {});
  const t = useTranslations("workspaceSettings");
  // The action answers with a catalogue key (ADR-0011).
  const error = useErrorText()(state.error, state.errorValues);

  return (
    <form action={formAction}>
      <input type="hidden" name="workspaceId" value={workspaceId} />
      <ConfirmByName
        name={name}
        action={t("delete")}
        label={t("confirmLabel")}
        hint={t.rich("confirmHint", { name, bdi: (chunks) => <strong dir="auto" className="font-semibold text-foreground">{chunks}</strong> })}
        error={error}
        pending={pending}
        id="delete-workspace-name"
      />
    </form>
  );
}
