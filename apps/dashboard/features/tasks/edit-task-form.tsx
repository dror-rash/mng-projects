"use client";

import { Button } from "@repo/ui/button";
import { FieldError } from "@repo/ui/field-error";
import { Input } from "@repo/ui/input";
import { NativeSelect } from "@repo/ui/native-select";
import { Textarea } from "@repo/ui/textarea";
import { useTranslations } from "next-intl";
import { useActionState, useState } from "react";

import type { FormState } from "@/features/forms/form-state";
import { useErrorText } from "@/features/forms/use-error-text";

import { MAX_DUE_DATE, MIN_DUE_DATE } from "./due-dates";
import { normalizeTaskPriority, parseTaskPriority, TASK_PRIORITIES } from "./task-priority";

import { updateTaskAction } from "./actions";

type Task = {
  id: string;
  title: string;
  description: string | null;
  organizationId: string | null;
  /** The task has a customer the user can't see (rule 7a); `organizationId` is then null, never its id. */
  customerHidden?: boolean;
  priority: string;
  dueDate: string | null;
  assigneeId: string | null;
  /** The assignee isn't one of the choices (an auditor, say); `assigneeId` is then null, never their id. */
  assigneeHidden?: boolean;
};
type MemberOption = { userId: string; name: string };
type CustomerOption = { id: string; name: string };

export function EditTaskForm({
  projectId,
  task,
  customers,
  members,
}: {
  projectId: string;
  task: Task;
  customers: CustomerOption[];
  members: MemberOption[];
}) {
  const [state, formAction, pending] = useActionState<FormState, FormData>(updateTaskAction, {});
  const priorityText = useTranslations("taskPriority");
  const t = useTranslations("taskForm");
  // The action answers with a catalogue key (ADR-0011).
  const errorText = useErrorText();
  const error = errorText(state.error, state.errorValues);
  const titleError = state.field === "title" ? error : undefined;
  // Errors that belong to no field (e.g. "This task no longer exists") show above the form.
  const formError = state.field ? undefined : error;
  const customerError = state.field === "customerId" ? error : undefined;
  const priorityError = state.field === "priority" ? error : undefined;
  const dueDateError = state.field === "dueDate" ? error : undefined;
  const assigneeError = state.field === "assigneeId" ? error : undefined;
  // An assignee who isn't one of the choices (an auditor, rule 7) shows as "Unassigned". Until I choose
  // someone, the form doesn't post the field, so the server keeps them rather than clearing them.
  const assigneeHidden =
    task.assigneeHidden === true || (task.assigneeId !== null && !members.some((m) => m.userId === task.assigneeId));
  const [assigneeChosen, setAssigneeChosen] = useState(false);
  const assigneeValue = state.values?.assigneeId ?? (assigneeHidden ? "" : (task.assigneeId ?? ""));
  // A submitted value is restored only if it is a real option, so the select never shows an unrelated one.
  const priority = parseTaskPriority(state.values?.priority) ?? normalizeTaskPriority(task.priority);
  // A customer that isn't one of my choices (a partner can't see it, rule 7a) shows as "No customer". Until
  // I choose another, the form doesn't post the field, so the server keeps it rather than clearing it.
  const customerHidden =
    task.customerHidden === true || (task.organizationId !== null && !customers.some((c) => c.id === task.organizationId));
  const [customerChosen, setCustomerChosen] = useState(false);
  // A submitted customer comes back only if it is one of my choices (or none): a refused one that isn't (a
  // tampered form) would otherwise show as "No customer", hiding the customer the task still has.
  const submittedCustomer = state.values?.customerId;
  const customerValue =
    submittedCustomer !== undefined && (submittedCustomer === "" || customers.some((c) => c.id === submittedCustomer))
      ? submittedCustomer
      : customerHidden
        ? ""
        : (task.organizationId ?? "");

  return (
    <form action={formAction} className="space-y-4">
      <FieldError message={formError} />
      <input type="hidden" name="projectId" value={projectId} />
      <input type="hidden" name="taskId" value={task.id} />
      <div className="space-y-1">
        <label htmlFor="title" className="text-sm font-medium">{t("title")}</label>
        <Input
          id="title"
          name="title"
          defaultValue={state.values?.title ?? task.title}
          aria-invalid={titleError ? true : undefined}
          aria-describedby={titleError ? "title-error" : undefined}
          required
        />
        <FieldError id="title-error" message={titleError} />
      </div>
      <div className="space-y-1">
        <label htmlFor="description" className="text-sm font-medium">{t("description")}</label>
        <Textarea id="description" name="description" defaultValue={state.values?.description ?? task.description ?? ""} rows={5} />
      </div>
      <div className="space-y-1">
        <label htmlFor="priority" className="text-sm font-medium">{t("priority")}</label>
        {/* Keyed on the value: a select only applies defaultValue when it mounts. */}
        <NativeSelect
          key={priority}
          id="priority"
          name="priority"
          defaultValue={priority}
          aria-invalid={priorityError ? true : undefined}
          aria-describedby={priorityError ? "priority-error" : undefined}
        >
          {TASK_PRIORITIES.map((p) => (
            <option key={p.priority} value={p.priority}>{priorityText(p.labelKey)}</option>
          ))}
        </NativeSelect>
        <FieldError id="priority-error" message={priorityError} />
      </div>
      <div className="space-y-1">
        <label htmlFor="dueDate" className="text-sm font-medium">{t("dueDate")}</label>
        <Input
          id="dueDate"
          name="dueDate"
          type="date"
          min={MIN_DUE_DATE}
          max={MAX_DUE_DATE}
          className="w-auto"
          defaultValue={state.values?.dueDate ?? task.dueDate ?? ""}
          aria-invalid={dueDateError ? true : undefined}
          aria-describedby={dueDateError ? "dueDate-error" : undefined}
        />
        <FieldError id="dueDate-error" message={dueDateError} />
      </div>
      <div className="space-y-1">
        <label htmlFor="assigneeId" className="text-sm font-medium">{t("assignee")}</label>
        {/* Keyed on the value: a select only applies defaultValue when it mounts. */}
        <NativeSelect
          key={assigneeValue}
          id="assigneeId"
          name={assigneeHidden && !assigneeChosen ? undefined : "assigneeId"}
          defaultValue={assigneeValue}
          onChange={() => setAssigneeChosen(true)}
          aria-invalid={assigneeError ? true : undefined}
          aria-describedby={assigneeError ? "assigneeId-error" : undefined}
        >
          <option value="">{t("unassigned")}</option>
          {members.map((m) => (
            <option key={m.userId} value={m.userId}>{m.name}</option>
          ))}
        </NativeSelect>
        <FieldError id="assigneeId-error" message={assigneeError} />
      </div>
      <div className="space-y-1">
        <label htmlFor="customerId" className="text-sm font-medium">{t("customer")}</label>
        {/* A select only applies defaultValue when it mounts, and React resets the form after every
            submit; keying on the value just submitted keeps the user's choice after an error. */}
        <NativeSelect
          key={customerValue}
          id="customerId"
          name={customerHidden && !customerChosen ? undefined : "customerId"}
          defaultValue={customerValue}
          onChange={() => setCustomerChosen(true)}
          aria-invalid={customerError ? true : undefined}
          aria-describedby={customerError ? "customerId-error" : undefined}
        >
          <option value="">{t("noCustomer")}</option>
          {customers.map((c) => (
            <option key={c.id} value={c.id}>{c.name}</option>
          ))}
        </NativeSelect>
        <FieldError id="customerId-error" message={customerError} />
      </div>
      <Button type="submit" disabled={pending}>{t("save")}</Button>
    </form>
  );
}
