import type * as Db from "@repo/db";
import { createLogger } from "@repo/log";
import { useLogger } from "@repo/log/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

// `copyProjectAction` with stand-ins around it: the workspace, the source lookup, the owner checks and the copy
// itself (their own tests and the acceptance scenarios cover what is copied and who may copy). What is checked
// here is the business event it logs once the copy is saved, and that a refusal logs nothing.

vi.mock("@/features/workspaces/require-workspace", () => ({
  requireWorkspaceForAction: async () => ({ session: { user: { id: "user-1" } }, workspace: { id: "ws-1", role: "admin" } }),
}));
const source = vi.hoisted(() => vi.fn());
vi.mock("./queries", () => ({ getProjectForUser: source }));
vi.mock("./project-owner-check", () => ({
  newProjectOwner: async () => ({ partnerId: null }),
  checkCustomerAndSite: async (_ws: string, _partner: string | null, value: Record<string, unknown>) => ({ ok: true, value }),
}));
vi.mock("./copy", () => ({ copyProject: async () => "project-2" }));
vi.mock("./revalidate", () => ({ revalidateOverviews: vi.fn() }));
const redirected = vi.hoisted(() => vi.fn());
vi.mock("@/features/navigation/redirect-from-action", () => ({ redirectFromAction: redirected }));
vi.mock("@repo/db", async (importOriginal) => ({
  ...(await importOriginal<typeof Db>()),
  withAccess: async (_userId: string, fn: () => Promise<unknown>) => fn(),
}));

const { copyProjectAction } = await import("./copy-project");

const post = (entries: Record<string, string>) => {
  const data = new FormData();
  for (const [name, value] of Object.entries(entries)) data.set(name, value);
  return copyProjectAction({}, data);
};

let logged: Record<string, unknown>[];
beforeEach(() => {
  logged = [];
  useLogger(createLogger({ write: (line) => void logged.push(JSON.parse(line)) }));
  source.mockReset().mockResolvedValue({ id: "project-1", canChange: true, workspaceId: "ws-1" });
  redirected.mockReset();
});

describe("copyProjectAction", () => {
  it("logs project.copied with the new project's id and its source's, without the name", async () => {
    await post({ sourceId: "project-1", name: "Secret roof job" });
    expect(redirected).toHaveBeenCalledWith("/projects/project-2");
    expect(logged).toEqual([
      expect.objectContaining({ severity: "INFO", event: "project.copied", feature: "projects", project_id: "project-2", source_project_id: "project-1" }),
    ]);
    expect(JSON.stringify(logged[0])).not.toContain("Secret roof job");
  });

  it("logs nothing for a source I can't change", async () => {
    source.mockResolvedValue({ id: "project-1", canChange: false, workspaceId: "ws-1" });
    await expect(post({ sourceId: "project-1", name: "Roof" })).rejects.toThrow("Not found");
    expect(logged).toEqual([]);
  });
});
