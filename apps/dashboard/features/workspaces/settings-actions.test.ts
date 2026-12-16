import type * as Db from "@repo/db";
import { createLogger } from "@repo/log";
import { useLogger } from "@repo/log/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

// Renaming and deleting a workspace with stand-ins around them: the session and workspace, the admin check,
// cookies, storage cleanup and the database. What is checked here is the business event each one logs once
// it has saved: the workspace's id, never its name; and nothing when it changed nothing.

vi.mock("./require-workspace", () => ({ requireWorkspaceForAction: async () => ({ session: { user: { id: "user-1" } }, workspace: { id: "ws-1" } }) }));
vi.mock("@/features/access/require-change", () => ({ isAdmin: async () => true }));
vi.mock("next/headers", () => ({ cookies: async () => ({ delete: vi.fn() }) }));
vi.mock("./workspace-files", () => ({ removeWorkspaceFiles: vi.fn() }));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
// A redirect throws, like Next's: the event must be logged before it.
vi.mock("@/features/navigation/redirect-from-action", () => ({
  redirectFromAction: async () => {
    throw new Error("NEXT_REDIRECT");
  },
}));
/** Every select comes to the locked workspace and my membership in one row; a delete returns the workspace. */
const db = vi.hoisted(() => ({ role: "admin" }));
vi.mock("@repo/db", async (importOriginal) => {
  const actual = await importOriginal<typeof Db>();
  const chain = (): unknown =>
    new Proxy(() => undefined, {
      get: (_target, prop) =>
        prop === "then" ? (resolve: (rows: unknown[]) => void) => resolve([{ id: "ws-1", name: "Acme Team", role: db.role }]) : () => chain(),
    });
  return { ...actual, getDb: () => chain(), withAccess: (_userId: string, fn: () => Promise<unknown>) => fn() };
});

const { deleteWorkspaceAction, renameWorkspaceAction } = await import("./settings-actions");

let logged: Record<string, unknown>[];
beforeEach(() => {
  db.role = "admin";
  logged = [];
  useLogger(createLogger({ write: (line) => void logged.push(JSON.parse(line)) }));
});

function form(entries: Record<string, string>) {
  const data = new FormData();
  for (const [name, value] of Object.entries({ workspaceId: "ws-1", ...entries })) data.set(name, value);
  return data;
}

describe("workspace settings events", () => {
  it("logs a renamed workspace by its id, never its name", async () => {
    expect(await renameWorkspaceAction({}, form({ name: "Northwind Team" }))).toEqual({});
    expect(logged).toEqual([expect.objectContaining({ severity: "INFO", event: "workspace.renamed", feature: "workspaces", workspace_id: "ws-1" })]);
    expect(JSON.stringify(logged)).not.toMatch(/Northwind|Acme/);
  });

  it("logs nothing when I'm no longer an admin under the lock", async () => {
    db.role = "worker";
    await renameWorkspaceAction({}, form({ name: "Northwind Team" }));
    await deleteWorkspaceAction({}, form({ confirmName: "Acme Team" }));
    expect(logged).toEqual([]);
  });

  it("logs a deleted workspace, before going to the next one", async () => {
    await expect(deleteWorkspaceAction({}, form({ confirmName: "Acme Team" }))).rejects.toThrow("NEXT_REDIRECT");
    expect(logged).toEqual([expect.objectContaining({ event: "workspace.deleted", feature: "workspaces", workspace_id: "ws-1" })]);
    expect(JSON.stringify(logged)).not.toContain("Acme");
  });

  it("logs nothing for a delete with the wrong name", async () => {
    await deleteWorkspaceAction({}, form({ confirmName: "Acme" }));
    expect(logged).toEqual([]);
  });
});
