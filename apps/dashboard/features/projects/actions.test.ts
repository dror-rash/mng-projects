import type * as Db from "@repo/db";
import { createLogger } from "@repo/log";
import { useLogger } from "@repo/log/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

// The project actions with stand-ins around them: the session and workspace, the access and owner checks (their
// own DB tests and the acceptance scenarios cover who may do what) and the database. What is checked here is the
// business event each one logs once it has saved, with ids and enums only, and that a refusal logs nothing.

vi.mock("@/features/auth/require-session", () => ({
  requireActionSession: async () => ({ user: { id: "user-1" } }),
}));
vi.mock("@/features/workspaces/require-workspace", () => ({
  requireWorkspaceForAction: async () => ({ session: { user: { id: "user-1" } }, workspace: { id: "ws-1", role: "admin" } }),
}));
const access = vi.hoisted(() => vi.fn());
vi.mock("./require-project-access", () => ({ requireProjectAccess: access }));
const owner = vi.hoisted(() => vi.fn());
vi.mock("./project-owner-check", () => ({
  newProjectOwner: owner,
  checkCustomerAndSite: async (_ws: string, _partner: string | null, value: Record<string, unknown>) => ({ ok: true, value }),
}));
vi.mock("./stage-history", () => ({ recordFirstStage: vi.fn() }));
vi.mock("./revalidate", () => ({ revalidateOverviews: vi.fn() }));
const redirected = vi.hoisted(() => vi.fn());
vi.mock("@/features/navigation/redirect-from-action", () => ({ redirectFromAction: redirected }));

const db = vi.hoisted(() => ({ writes: 0 }));
vi.mock("@repo/db", async (importOriginal) => {
  const actual = await importOriginal<typeof Db>();
  const fake = {
    insert: () => ({ values: async () => void (db.writes += 1) }),
    update: () => ({ set: () => ({ where: async () => void (db.writes += 1) }) }),
  };
  return { ...actual, getDb: () => fake, withAccess: async (_userId: string, fn: () => Promise<unknown>) => fn() };
});

const { createProjectAction, deleteProjectAction, setProjectLifecycleAction, updateProjectAction } = await import("./actions");

const form = (entries: Record<string, string>) => {
  const data = new FormData();
  for (const [name, value] of Object.entries(entries)) data.set(name, value);
  return data;
};

let logged: Record<string, unknown>[];
beforeEach(() => {
  db.writes = 0;
  logged = [];
  useLogger(createLogger({ write: (line) => void logged.push(JSON.parse(line)) }));
  access.mockReset().mockImplementation(async (_userId: string, projectId: string) => ({ id: projectId, workspaceId: "ws-1", partnerId: null }));
  owner.mockReset().mockResolvedValue({ partnerId: null });
  redirected.mockReset();
});

describe("createProjectAction", () => {
  it("logs project.created with the new id and its stage, without the name", async () => {
    await createProjectAction({}, form({ name: "Secret roof job", customerId: "", stage: "quote" }));
    expect(db.writes).toBe(1);
    expect(logged).toHaveLength(1);
    const id = String(redirected.mock.calls[0]?.[0]).replace("/projects/", "");
    expect(logged[0]).toMatchObject({ severity: "INFO", event: "project.created", feature: "projects", project_id: id, stage: "quote" });
    expect(JSON.stringify(logged[0])).not.toContain("Secret roof job");
  });

  it("logs nothing when the form is refused", async () => {
    owner.mockResolvedValue(null);
    await createProjectAction({}, form({ name: "Roof" }));
    expect(logged).toEqual([]);
  });
});

describe("updateProjectAction", () => {
  it("logs project.updated with the project id", async () => {
    await updateProjectAction({}, form({ projectId: "project-1", name: "Secret roof job" }));
    expect(logged).toEqual([expect.objectContaining({ event: "project.updated", feature: "projects", project_id: "project-1" })]);
    expect(JSON.stringify(logged[0])).not.toContain("Secret roof job");
  });

  it("logs nothing for a project I can't change", async () => {
    access.mockRejectedValue(new Error("Not found"));
    await expect(updateProjectAction({}, form({ projectId: "p", name: "Roof" }))).rejects.toThrow("Not found");
    expect(logged).toEqual([]);
  });
});

describe("setProjectLifecycleAction", () => {
  it("logs project.lifecycle.changed with the lifecycle set, for cancel and reopen", async () => {
    await setProjectLifecycleAction(form({ projectId: "project-1", lifecycle: "canceled" }));
    await setProjectLifecycleAction(form({ projectId: "project-1", lifecycle: "active" }));
    expect(logged).toEqual([
      expect.objectContaining({ event: "project.lifecycle.changed", feature: "projects", project_id: "project-1", to_lifecycle: "canceled" }),
      expect.objectContaining({ event: "project.lifecycle.changed", feature: "projects", project_id: "project-1", to_lifecycle: "active" }),
    ]);
  });

  it("logs nothing for a made-up lifecycle", async () => {
    await expect(setProjectLifecycleAction(form({ projectId: "project-1", lifecycle: "gone" }))).rejects.toThrow();
    expect(logged).toEqual([]);
  });
});

describe("deleteProjectAction", () => {
  it("logs project.deleted with the project id, before going home", async () => {
    redirected.mockImplementation(async () => {
      expect(logged).toHaveLength(1);
    });
    await deleteProjectAction(form({ projectId: "project-1" }));
    expect(redirected).toHaveBeenCalledWith("/");
    expect(logged).toEqual([expect.objectContaining({ event: "project.deleted", feature: "projects", project_id: "project-1" })]);
  });

  it("logs nothing for a project I can't change", async () => {
    access.mockRejectedValue(new Error("Not found"));
    await expect(deleteProjectAction(form({ projectId: "p" }))).rejects.toThrow("Not found");
    expect(logged).toEqual([]);
  });
});
