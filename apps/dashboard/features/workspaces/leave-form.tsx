"use client";

import { Button } from "@repo/ui/button";
import { FieldError } from "@repo/ui/field-error";
import { useTranslations } from "next-intl";
import { useActionState } from "react";

import type { FormState } from "@/features/forms/form-state";
import { useErrorText } from "@/features/forms/use-error-text";

import { leaveWorkspaceAction } from "./actions";

/** Leaves the workspace; its text comes from the `members` messages. */
export function LeaveForm({ workspaceId }: { workspaceId: string }) {
  const [state, formAction, pending] = useActionState<FormState, FormData>(leaveWorkspaceAction, {});
  const t = useTranslations("members");
  const error = useErrorText()(state.error, state.errorValues);

  return (
    <form action={formAction} className="space-y-2">
      <input type="hidden" name="workspaceId" value={workspaceId} />
      <Button type="submit" variant="outline" size="sm" disabled={pending}>{t("leave")}</Button>
      <FieldError message={error} />
    </form>
  );
}
