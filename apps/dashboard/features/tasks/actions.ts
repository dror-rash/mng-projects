"use server";

import { and, eq, getDb, isNull, schema, sql, withAccess } from "@repo/db";
import { log } from "@repo/log/server";
import { revalidatePath } from "next/cache";

import { requireActionSession } from "@/features/auth/require-session";
import { type FormState, invalid } from "@/features/forms/form-state";
import { redirectFromAction } from "@/features/navigation/redirect-from-action";
import { isCustomerChoice } from "@/features/organizations/customer-names";
import { isAssignable } from "@/features/workspaces/members";
import { projectTabPath } from "@/features/projects/project-tabs";
import { revalidateOverviews } from "@/features/projects/revalidate";
import { requireProjectAccess, requireProjectWorkAccess } from "@/features/projects/require-project-access";

import { nextCompletedAt } from "./activity";
import { parseTaskInput } from "./task-input";
import { DEFAULT_PRIORITY } from "./task-priority";
import { parseTaskStatus } from "./task-status";

// Each action does its reads and writes in one `withAccess` transaction, and redirects after it commits.

/** The project's board plus every page that shows task counts, a customer's open tasks, or My tasks. */
function revalidateProject(projectId: string) {
  revalidatePath(`/projects/${projectId}`);
  revalidatePath("/customers/[customerId]", "page");
  revalidatePath("/my-tasks");
  revalidateOverviews();
}

/** The form's task of the project, not deleted. */
function taskInProject(formData: FormData, projectId: string) {
  return and(
    eq(schema.task.id, String(formData.get("taskId") ?? "")),
    eq(schema.task.projectId, projectId),
    isNull(schema.task.deletedAt),
  );
}

type Project = Awaited<ReturnType<typeof requireProjectAccess>>;

/**
 * Why a task's customer or assignee can't be saved in `project`, or null when both can: the customer must
 * be one of the user's choices, in a partner's project one of the partner's (rule 7a); the assignee must
 * be assignable there (rule 7). A tampered id gets the same answer as a made-up one. Inside `withAccess`.
 * The error is a catalogue key (ADR-0011): the form translates it.
 */
async function refusal(project: Project, organizationId: string | null | undefined, assigneeId: string | null | undefined) {
  if (organizationId && !(await isCustomerChoice(project.workspaceId, project.partnerId, organizationId))) {
    return { error: "taskForm.errors.customerNotYours", field: "customerId" };
  }
  if (assigneeId && !(await isAssignable(assigneeId, project))) {
    return { error: "taskForm.errors.assigneeNotMember", field: "assigneeId" };
  }
  return null;
}

/**
 * Runs `fn` as the signed-in user with the project of the form, if they can work on it (add, edit and move
 * tasks: also its crew's workers, task 056), or with `change`, if they can change it (delete tasks).
 */
async function withProject<T>(formData: FormData, fn: (project: Project) => Promise<T>, need: "work" | "change" = "work") {
  const session = await requireActionSession();
  const require = need === "change" ? requireProjectAccess : requireProjectWorkAccess;
  return withAccess(session.user.id, async () => fn(await require(session.user.id, String(formData.get("projectId") ?? ""))));
}

export async function createTaskAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const result = await withProject(formData, async (project) => {
    const input = parseTaskInput(formData);
    if (!input.ok) {
      return invalid(input.error, formData, input.field);
    }

    const { organizationId, priority, dueDate, assigneeId, ...fields } = input.value;
    const refused = await refusal(project, organizationId, assigneeId);
    if (refused) {
      return invalid(refused.error, formData, refused.field);
    }

    // A new task is about the project's customer unless the form chose otherwise.
    const id = crypto.randomUUID();
    await getDb()
      .insert(schema.task)
      .values({
        id,
        projectId: project.id,
        ...fields,
        organizationId: organizationId === undefined ? project.organizationId : organizationId,
        ...(priority && { priority }),
        ...(dueDate !== undefined && { dueDate }),
        ...(assigneeId !== undefined && { assigneeId }),
      });
    return { projectId: project.id, taskId: id, priority: priority ?? DEFAULT_PRIORITY, assigned: Boolean(assigneeId), hasDueDate: Boolean(dueDate) };
  });
  if (!("projectId" in result)) {
    return result;
  }
  log.info("Task created", {
    event: "task.created",
    feature: "tasks",
    task_id: result.taskId,
    project_id: result.projectId,
    priority: result.priority,
    assigned: result.assigned,
    has_due_date: result.hasDueDate,
  });
  revalidateProject(result.projectId);
  return {};
}

export async function updateTaskStatusAction(formData: FormData) {
  const { projectId, fromStatus, toStatus } = await withProject(formData, async (project) => {
    const status = parseTaskStatus(formData.get("status"));
    if (!status) {
      throw new Error("Unknown task status");
    }

    const db = getDb();
    const [task] = await db
      .select({ status: schema.task.status, completedAt: schema.task.completedAt })
      .from(schema.task)
      .where(taskInProject(formData, project.id));
    if (!task) {
      throw new Error("Task not found");
    }

    const now = new Date();
    await db
      .update(schema.task)
      .set({ status, completedAt: nextCompletedAt(task, status, now), updatedAt: now })
      .where(taskInProject(formData, project.id));
    return { projectId: project.id, fromStatus: task.status, toStatus: status };
  });
  log.info("Task status changed", {
    event: "task.status.changed",
    feature: "tasks",
    task_id: String(formData.get("taskId") ?? ""),
    project_id: projectId,
    from_status: fromStatus,
    to_status: toStatus,
  });
  revalidateProject(projectId);
}

/**
 * Soft-deletes the form's task of `project` (design rule 8) through `delete_task`, which checks again that
 * the user can change its project: a partner's users can't update a task into one they can't see.
 */
async function softDeleteTask(formData: FormData, project: Project) {
  const db = getDb();
  const task = db.select({ id: schema.task.id }).from(schema.task).where(taskInProject(formData, project.id));
  await db.execute(sql`select delete_task(t.id) from (${task}) t`);
}

function logTaskDeleted(formData: FormData, projectId: string, via: "board" | "task_page") {
  log.info("Task deleted", { event: "task.deleted", feature: "tasks", task_id: String(formData.get("taskId") ?? ""), project_id: projectId, via });
}

export async function deleteTaskAction(formData: FormData) {
  const projectId = await withProject(
    formData,
    async (project) => {
      await softDeleteTask(formData, project);
      return project.id;
    },
    "change",
  );
  logTaskDeleted(formData, projectId, "board");
  revalidateProject(projectId);
}

export async function updateTaskAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const result = await withProject(formData, async (project) => {
    const input = parseTaskInput(formData);
    if (!input.ok) {
      return invalid(input.error, formData, input.field);
    }

    const { organizationId, priority, dueDate, assigneeId, ...fields } = input.value;
    const refused = await refusal(project, organizationId, assigneeId);
    if (refused) {
      return invalid(refused.error, formData, refused.field);
    }

    const updated = await getDb()
      .update(schema.task)
      .set({
        ...fields,
        ...(organizationId !== undefined && { organizationId }),
        ...(priority && { priority }),
        ...(dueDate !== undefined && { dueDate }),
        ...(assigneeId !== undefined && { assigneeId }),
        updatedAt: new Date(),
      })
      .where(taskInProject(formData, project.id))
      .returning({ id: schema.task.id });
    if (updated.length === 0) {
      return invalid("taskForm.errors.taskGone", formData);
    }
    // Whether the task is assigned after the change; undefined (left out of the line) when the form has no assignee.
    return { projectId: project.id, assigned: assigneeId === undefined ? undefined : assigneeId !== null };
  });
  if (!("projectId" in result)) {
    return result;
  }
  log.info("Task updated", {
    event: "task.updated",
    feature: "tasks",
    task_id: String(formData.get("taskId") ?? ""),
    project_id: result.projectId,
    assigned: result.assigned,
  });
  revalidatePath(`/projects/${result.projectId}/tasks/${String(formData.get("taskId") ?? "")}`);
  revalidateProject(result.projectId);
  return {};
}

/** Delete from the task's own page, then go back to the board, on the Overview tab (task 122). */
export async function deleteTaskFromPageAction(formData: FormData) {
  const projectId = await withProject(
    formData,
    async (project) => {
      await softDeleteTask(formData, project);
      return project.id;
    },
    "change",
  );
  logTaskDeleted(formData, projectId, "task_page");
  revalidateProject(projectId);
  return redirectFromAction(projectTabPath(projectId, "overview"));
}
