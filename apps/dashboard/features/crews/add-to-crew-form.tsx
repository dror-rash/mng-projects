"use client";

import { Button } from "@repo/ui/button";
import { FieldError } from "@repo/ui/field-error";
import { NativeSelect } from "@repo/ui/native-select";
import { useTranslations } from "next-intl";
import { useActionState } from "react";

import type { FormState } from "@/features/forms/form-state";
import { useErrorText } from "@/features/forms/use-error-text";

import { addCrewMemberAction } from "./actions";

/** The admin's form to put one of the workspace's workers on a project's crew (task 056). Its text: the `crew` messages. */
export function AddToCrewForm({ projectId, workers }: { projectId: string; workers: { userId: string; name: string }[] }) {
  const [state, formAction, pending] = useActionState<FormState, FormData>(addCrewMemberAction, {});
  const t = useTranslations("crew");
  // The action answers with a catalogue key (ADR-0011).
  const error = useErrorText()(state.error, state.errorValues);
  if (workers.length === 0) {
    return <p className="text-muted-foreground">{t("noWorkers")}</p>;
  }
  const chosen = state.values?.userId ?? workers[0]!.userId;
  return (
    <form action={formAction} className="flex flex-wrap items-end gap-2">
      <input type="hidden" name="projectId" value={projectId} />
      <div className="space-y-1">
        <label htmlFor="crew-userId" className="text-sm font-medium">{t("workerToAdd")}</label>
        {/* Keyed on the value: a select only applies defaultValue when it mounts. */}
        <NativeSelect
          key={chosen}
          id="crew-userId"
          name="userId"
          defaultValue={chosen}
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? "crew-userId-error" : undefined}
        >
          {workers.map((w) => (
            <option key={w.userId} value={w.userId}>{w.name}</option>
          ))}
        </NativeSelect>
      </div>
      <Button type="submit" variant="outline" disabled={pending}>{t("add")}</Button>
      <FieldError id="crew-userId-error" message={error} />
    </form>
  );
}
