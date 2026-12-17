import { cleanText } from "@/features/forms/clean-text";

import { type CalendarDate, parseDueDate } from "./due-dates";
import { parseTaskPriority, type TaskPriority } from "./task-priority";

/**
 * `organizationId`: the chosen customer, `null` for none, or `undefined` when the form has no customer
 * field (the board's quick add), meaning "leave it / use the project's". Callers check the customer is in the project's workspace.
 */
export type TaskInput = {
  title: string;
  description: string | null;
  organizationId: string | null | undefined;
  /** `undefined` when the form has no priority field (quick add): keep the current one / the default. */
  priority: TaskPriority | undefined;
  /** `null` clears it; `undefined` when the form has no due-date field (quick add). */
  dueDate: CalendarDate | null | undefined;
  /** Same three states as `organizationId`; callers check the assignee is a member of the workspace. */
  assigneeId: string | null | undefined;
};

/** `error` is a catalogue key (ADR-0011): the form translates it. */
export function parseTaskInput(
  formData: FormData,
): { ok: true; value: TaskInput } | { ok: false; error: string; field: "title" | "priority" | "dueDate" } {
  const title = cleanText(formData.get("title"));
  const description = cleanText(formData.get("description"));
  if (!title) {
    return { ok: false, field: "title", error: "taskForm.errors.titleRequired" };
  }
  const customerId = formData.get("customerId");
  const organizationId = customerId === null ? undefined : String(customerId).trim() || null;
  const rawPriority = formData.get("priority");
  const priority = rawPriority === null ? undefined : parseTaskPriority(String(rawPriority).trim());
  if (priority === null) {
    return { ok: false, field: "priority", error: "taskForm.errors.choosePriority" };
  }
  const dueDate = parseDueDate(formData.get("dueDate"));
  if (!dueDate.ok) {
    return { ok: false, field: "dueDate", error: "taskForm.errors.invalidDate" };
  }
  const rawAssignee = formData.get("assigneeId");
  const assigneeId = rawAssignee === null ? undefined : String(rawAssignee).trim() || null;
  return {
    ok: true,
    value: { title, description: description || null, organizationId, priority, dueDate: dueDate.value, assigneeId },
  };
}
