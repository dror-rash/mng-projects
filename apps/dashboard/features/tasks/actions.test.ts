import type * as Db from "@repo/db";
import { createLogger } from "@repo/log";
import { useLogger } from "@repo/log/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

// The task actions with stand-ins around them: the session, the project access checks, the customer and assignee
// checks (their own DB tests and the acceptance scenarios cover who may do what) and the database. What is checked
// here is the business event each one logs once it has saved, with ids, enums and booleans only (never the
// assignee or the title), and that a refusal logs nothing.

vi.mock("@/features/auth/require-session", () => ({
  requireActionSession: async () => ({ user: { id: "user-1" } }),
}));
const access = vi.hoisted(() => vi.fn());
vi.mock("@/features/projects/require-project-access", () => ({ requireProjectAccess: access, requireProjectWorkAccess: access }));
const assignable = vi.hoisted(() => vi.fn());
vi.mock("@/features/workspaces/members", () => ({ isAssignable: assignable }));
vi.mock("@/features/organizations/customer-names", () => ({ isCustomerChoice: async () => true }));
vi.mock("@/features/projects/revalidate", () => ({ revalidateOverviews: vi.fn() }));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
const redirected = vi.hoisted(() => vi.fn());
vi.mock("@/features/navigation/redirect-from-action", () => ({ redirectFromAction: redirected }));

const db = vi.hoisted(() => ({
  /** The task's row as stored, or none. */
  task: [] as { status: string; completedAt: Date | null }[],
  inserts: [] as Record<string, unknown>[],
}));
vi.mock("@repo/db", async (importOriginal) => {
  const actual = await importOriginal<typeof Db>();
  const fake = {
    insert: () => ({ values: async (values: Record<string, unknown>) => void db.inserts.push(values) }),
    select: () => ({ from: () => ({ where: async () => db.task }) }),
    update: () => ({
      set: () => ({ where: () => Object.assign(Promise.resolve(), { returning: async () => db.task.map(() => ({ id: "task-1" })) }) }),
    }),
    execute: async () => undefined,
  };
  return { ...actual, getDb: () => fake, withAccess: async (_userId: string, fn: () => Promise<unknown>) => fn() };
});

const { createTaskAction, deleteTaskAction, deleteTaskFromPageAction, updateTaskAction, updateTaskStatusAction } = await import("./actions");

const form = (entries: Record<string, string>) => {
  const data = new FormData();
  for (const [name, value] of Object.entries(entries)) data.set(name, value);
  return data;
};

let logged: Record<string, unknown>[];
beforeEach(() => {
  logged = [];
  useLogger(createLogger({ write: (line) => void logged.push(JSON.parse(line)) }));
  db.task = [{ status: "todo", completedAt: null }];
  db.inserts = [];
  access.mockReset().mockImplementation(async (_userId: string, projectId: string) => ({
    id: projectId,
    workspaceId: "ws-1",
    partnerId: null,
    organizationId: "org-1",
  }));
  assignable.mockReset().mockResolvedValue(true);
  redirected.mockReset();
});

describe("createTaskAction", () => {
  it("logs task.created with the ids, priority and whether it is assigned, never the assignee or the title", async () => {
    await createTaskAction({}, form({ projectId: "project-1", title: "Call Dana", priority: "high", assigneeId: "person-7", dueDate: "2030-01-02" }));
    expect(db.inserts).toHaveLength(1);
    expect(logged).toEqual([
      expect.objectContaining({
        severity: "INFO",
        event: "task.created",
        feature: "tasks",
        task_id: db.inserts[0]?.id,
        project_id: "project-1",
        priority: "high",
        assigned: true,
        has_due_date: true,
      }),
    ]);
    const line = JSON.stringify(logged[0]);
    expect(line).not.toContain("person-7");
    expect(line).not.toContain("Call Dana");
  });

  it("logs the default priority and an unassigned task", async () => {
    await createTaskAction({}, form({ projectId: "project-1", title: "Call" }));
    expect(logged).toEqual([expect.objectContaining({ event: "task.created", priority: "medium", assigned: false, has_due_date: false })]);
  });

  it("logs nothing when the form is refused", async () => {
    await createTaskAction({}, form({ projectId: "project-1", title: "" }));
    assignable.mockResolvedValue(false);
    await createTaskAction({}, form({ projectId: "project-1", title: "Call", assigneeId: "someone-else" }));
    expect(db.inserts).toEqual([]);
    expect(logged).toEqual([]);
  });
});

describe("updateTaskAction", () => {
  it("logs task.updated with the ids and whether it is assigned, never the assignee", async () => {
    await updateTaskAction({}, form({ projectId: "project-1", taskId: "task-1", title: "Call Dana", assigneeId: "person-7" }));
    expect(logged).toEqual([
      expect.objectContaining({ severity: "INFO", event: "task.updated", feature: "tasks", task_id: "task-1", project_id: "project-1", assigned: true }),
    ]);
    const line = JSON.stringify(logged[0]);
    expect(line).not.toContain("person-7");
    expect(line).not.toContain("Call Dana");
  });

  it("logs an unassigned task when the assignee is cleared", async () => {
    await updateTaskAction({}, form({ projectId: "project-1", taskId: "task-1", title: "Call", assigneeId: "" }));
    expect(logged).toEqual([expect.objectContaining({ event: "task.updated", assigned: false })]);
  });

  it("logs nothing when the task no longer exists", async () => {
    db.task = [];
    await updateTaskAction({}, form({ projectId: "project-1", taskId: "gone", title: "Call" }));
    expect(logged).toEqual([]);
  });
});

describe("updateTaskStatusAction", () => {
  it("logs task.status.changed with the from and to statuses", async () => {
    db.task = [{ status: "todo", completedAt: null }];
    await updateTaskStatusAction(form({ projectId: "project-1", taskId: "task-1", status: "done" }));
    expect(logged).toEqual([
      expect.objectContaining({
        severity: "INFO",
        event: "task.status.changed",
        feature: "tasks",
        task_id: "task-1",
        project_id: "project-1",
        from_status: "todo",
        to_status: "done",
      }),
    ]);
  });

  it("logs nothing for an unknown status or a missing task", async () => {
    await expect(updateTaskStatusAction(form({ projectId: "project-1", taskId: "task-1", status: "made-up" }))).rejects.toThrow();
    db.task = [];
    await expect(updateTaskStatusAction(form({ projectId: "project-1", taskId: "gone", status: "done" }))).rejects.toThrow();
    expect(logged).toEqual([]);
  });
});

describe("deleteTaskAction and deleteTaskFromPageAction", () => {
  it("log task.deleted with the ids and where it was deleted from", async () => {
    await deleteTaskAction(form({ projectId: "project-1", taskId: "task-1" }));
    redirected.mockImplementation(async () => {
      expect(logged).toHaveLength(2);
    });
    await deleteTaskFromPageAction(form({ projectId: "project-1", taskId: "task-1" }));
    expect(redirected).toHaveBeenCalledTimes(1);
    expect(logged).toEqual([
      expect.objectContaining({ event: "task.deleted", feature: "tasks", task_id: "task-1", project_id: "project-1", via: "board" }),
      expect.objectContaining({ event: "task.deleted", feature: "tasks", task_id: "task-1", project_id: "project-1", via: "task_page" }),
    ]);
  });

  it("log nothing for a project I can't change", async () => {
    access.mockRejectedValue(new Error("Not found"));
    await expect(deleteTaskAction(form({ projectId: "p", taskId: "task-1" }))).rejects.toThrow("Not found");
    await expect(deleteTaskFromPageAction(form({ projectId: "p", taskId: "task-1" }))).rejects.toThrow("Not found");
    expect(logged).toEqual([]);
  });
});
