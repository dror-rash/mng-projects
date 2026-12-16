import type * as Db from "@repo/db";
import { createLogger } from "@repo/log";
import { useLogger } from "@repo/log/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

// The crew actions with stand-ins around them: the session, the project lookup, the admin check and the worker
// choices (their own DB tests and the acceptance scenarios cover who may change a crew) and the database. What is
// checked here is the business event each one logs once it has saved, with the project id and never the worker's,
// and that a refusal logs nothing.

vi.mock("@/features/auth/require-session", () => ({
  requireActionSession: async () => ({ user: { id: "user-1" } }),
}));
const project = vi.hoisted(() => vi.fn());
vi.mock("@/features/projects/queries", () => ({ getProjectForUser: project }));
vi.mock("@/features/access/require-change", () => ({ requireAdmin: async () => undefined }));
vi.mock("./queries", () => ({ listCrewChoices: async () => [{ userId: "worker-7" }] }));
vi.mock("@/features/projects/revalidate", () => ({ revalidateOverviews: vi.fn() }));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));

const db = vi.hoisted(() => ({ writes: 0 }));
vi.mock("@repo/db", async (importOriginal) => {
  const actual = await importOriginal<typeof Db>();
  const fake = {
    insert: () => ({ values: async () => void (db.writes += 1) }),
    delete: () => ({ where: async () => void (db.writes += 1) }),
  };
  return { ...actual, getDb: () => fake, withAccess: async (_userId: string, fn: () => Promise<unknown>) => fn() };
});

const { addCrewMemberAction, removeCrewMemberAction } = await import("./actions");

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
  project.mockReset().mockImplementation(async (_userId: string, id: string) => ({ id, workspaceId: "ws-1" }));
});

describe("addCrewMemberAction", () => {
  it("logs crew.member.added with the project id, never the worker's", async () => {
    await addCrewMemberAction({}, form({ projectId: "project-1", userId: "worker-7" }));
    expect(db.writes).toBe(1);
    expect(logged).toEqual([expect.objectContaining({ severity: "INFO", event: "crew.member.added", feature: "crews", project_id: "project-1" })]);
    expect(JSON.stringify(logged[0])).not.toContain("worker-7");
  });

  it("logs nothing for a worker the select doesn't offer, or a project I can't see", async () => {
    await addCrewMemberAction({}, form({ projectId: "project-1", userId: "someone-else" }));
    project.mockResolvedValue(undefined);
    await expect(addCrewMemberAction({}, form({ projectId: "p", userId: "worker-7" }))).rejects.toThrow("Not found");
    expect(logged).toEqual([]);
  });
});

describe("removeCrewMemberAction", () => {
  it("logs crew.member.removed with the project id, never the worker's", async () => {
    await removeCrewMemberAction(form({ projectId: "project-1", userId: "worker-7" }));
    expect(logged).toEqual([expect.objectContaining({ severity: "INFO", event: "crew.member.removed", feature: "crews", project_id: "project-1" })]);
    expect(JSON.stringify(logged[0])).not.toContain("worker-7");
  });

  it("logs nothing for a project I can't see", async () => {
    project.mockResolvedValue(undefined);
    await expect(removeCrewMemberAction(form({ projectId: "p", userId: "worker-7" }))).rejects.toThrow("Not found");
    expect(logged).toEqual([]);
  });
});
