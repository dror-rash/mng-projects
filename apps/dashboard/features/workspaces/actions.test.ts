import type * as Db from "@repo/db";
import { createLogger } from "@repo/log";
import { useLogger } from "@repo/log/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

// The workspace, invite and member actions with stand-ins around them: the session and workspace, the admin
// check, cookies and headers, the queries and the database. What is checked here is the business event each
// one logs once it has saved: ids and role enums, never who was invited, changed or removed, the invite link
// or the workspace's name; and nothing when it changed nothing.

const session = { user: { id: "user-1", name: "Dana Levi", email: "dana@acme.example" } };
vi.mock("@repo/auth/server", () => ({ getSession: async () => session }));
vi.mock("./require-workspace", () => ({ requireWorkspaceForAction: async () => ({ session, workspace: { id: "ws-1" } }) }));
vi.mock("@/features/access/require-change", () => ({ isAdmin: async () => true }));
vi.mock("next/headers", () => ({
  cookies: async () => ({ get: () => ({ value: "invite-token-secret" }), set: vi.fn(), delete: vi.fn() }),
  headers: async () => new Headers({ host: "localhost:3002" }),
}));
vi.mock("./queries", () => ({
  createWorkspace: async () => "ws-new",
  ensurePersonalWorkspace: async () => undefined,
  isMember: async () => true,
  listMemberships: async () => [{ workspaceId: "ws-1" }],
}));
vi.mock("./members", () => ({
  findInvite: async () => ({ id: "invite-1", workspaceId: "ws-2", workspaceName: "Acme Team", expiresAt: new Date(Date.now() + 86_400_000), revokedAt: null, role: "worker", partnerId: null, partnerDeleted: false }),
}));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
// A redirect throws, like Next's: the event must be logged before it.
vi.mock("@/features/navigation/redirect-from-action", () => ({
  redirectFromAction: async () => {
    throw new Error("NEXT_REDIRECT");
  },
}));
/** The workspace's members (every select comes to them) and what `join_workspace` answers. */
const db = vi.hoisted(() => ({
  members: [] as { userId: string; role: string; partnerId: string | null; name?: string }[],
  updated: [{ id: "invite-1" }] as unknown[],
  join: "joined",
}));
vi.mock("@repo/db", async (importOriginal) => {
  const actual = await importOriginal<typeof Db>();
  const answer = (first: string) =>
    first === "execute" ? { rows: [{ result: db.join }] } : first === "update" ? db.updated : first === "select" ? db.members : [];
  const chain = (first?: string): unknown =>
    new Proxy(() => undefined, {
      get: (_target, prop) =>
        prop === "then" ? (resolve: (value: unknown) => void) => resolve(answer(first ?? "")) : () => chain(first ?? String(prop)),
    });
  return { ...actual, getDb: () => chain(), withAccess: (_userId: string, fn: () => Promise<unknown>) => fn() };
});

const { changeRoleAction, createInviteAction, createWorkspaceAction, joinWorkspaceAction, leaveWorkspaceAction, removeMemberAction, revokeInviteAction } =
  await import("./actions");

let logged: Record<string, unknown>[];
beforeEach(() => {
  db.members = [
    { userId: "user-1", role: "admin", partnerId: null },
    { userId: "user-2", role: "worker", partnerId: null },
  ];
  db.updated = [{ id: "invite-1" }];
  db.join = "joined";
  logged = [];
  useLogger(createLogger({ write: (line) => void logged.push(JSON.parse(line)) }));
});

function form(entries: Record<string, string> = {}) {
  const data = new FormData();
  for (const [name, value] of Object.entries({ workspaceId: "ws-1", ...entries })) data.set(name, value);
  return data;
}

function expectNoPeople() {
  const line = JSON.stringify(logged);
  for (const personal of ["user-1", "user-2", "Dana", "dana@", "invite-token", "Acme", "Northwind"]) expect(line).not.toContain(personal);
}

describe("workspace events", () => {
  it("logs a created workspace by its id, before switching to it", async () => {
    await expect(createWorkspaceAction({}, form({ name: "Acme Team" }))).rejects.toThrow("NEXT_REDIRECT");
    expect(logged).toEqual([expect.objectContaining({ severity: "INFO", event: "workspace.created", feature: "workspaces", workspace_id: "ws-new" })]);
    expectNoPeople();
  });

  it("logs nothing for a workspace without a name", async () => {
    await createWorkspaceAction({}, form({ name: "" }));
    expect(logged).toEqual([]);
  });
});

describe("invite events", () => {
  it("logs a created invite link with the role it gives, never the link", async () => {
    const created = await createInviteAction({}, form({ role: "worker" }));
    expect(created.link).toBeTruthy();
    expect(logged).toEqual([expect.objectContaining({ event: "workspace.invite.created", feature: "workspaces", workspace_id: "ws-1", role: "worker" })]);
    const token = created.link!.split("/").pop()!;
    expect(JSON.stringify(logged)).not.toContain(token);
    expectNoPeople();
  });

  it("logs a partner's invite link as the partner role, and nothing for an unknown role", async () => {
    db.members = [{ userId: "user-1", role: "admin", partnerId: null, name: "Northwind" }];
    await createInviteAction({}, form({ role: "partner:partner-1" }));
    await createInviteAction({}, form({ role: "owner" }));
    expect(logged).toEqual([expect.objectContaining({ event: "workspace.invite.created", role: "partner" })]);
    expectNoPeople();
  });

  it("logs a revoked invite link, and nothing for one already revoked", async () => {
    expect(await revokeInviteAction({}, form({ inviteId: "invite-1" }))).toEqual({});
    db.updated = [];
    await revokeInviteAction({}, form({ inviteId: "invite-1" }));
    expect(logged).toEqual([expect.objectContaining({ event: "workspace.invite.revoked", feature: "workspaces", workspace_id: "ws-1" })]);
  });

  it("logs a joined workspace with the role the link gave, before switching to it", async () => {
    await expect(joinWorkspaceAction({}, form())).rejects.toThrow("NEXT_REDIRECT");
    expect(logged).toEqual([expect.objectContaining({ event: "workspace.member.joined", feature: "workspaces", workspace_id: "ws-2", role: "worker" })]);
    expectNoPeople();
  });

  it("logs nothing when the link was revoked meanwhile or I'm already a member", async () => {
    db.join = "invalid";
    await joinWorkspaceAction({}, form());
    db.join = "member";
    await joinWorkspaceAction({}, form());
    expect(logged).toEqual([]);
  });
});

describe("member events", () => {
  it("logs a changed role with the role it left and the one it got, never whose", async () => {
    expect(await changeRoleAction({}, form({ userId: "user-2", role: "auditor" }))).toEqual({});
    expect(logged).toEqual([
      expect.objectContaining({ event: "workspace.member.role.changed", feature: "workspaces", workspace_id: "ws-1", from_role: "worker", to_role: "auditor" }),
    ]);
    expectNoPeople();
  });

  it("logs nothing for the same role again, or one that would leave no admin", async () => {
    await changeRoleAction({}, form({ userId: "user-2", role: "worker" }));
    expect(await changeRoleAction({}, form({ userId: "user-1", role: "worker" }))).toMatchObject({ error: expect.any(String) });
    expect(logged).toEqual([]);
  });

  it("logs a removed member with the role they had and whether open links were revoked", async () => {
    expect(await removeMemberAction({}, form({ userId: "user-2", revokeInvites: "on" }))).toEqual({});
    expect(logged).toEqual([
      expect.objectContaining({ event: "workspace.member.removed", feature: "workspaces", workspace_id: "ws-1", from_role: "worker", invites_revoked: true }),
    ]);
    expectNoPeople();
  });

  it("logs nothing for removing someone who isn't a member", async () => {
    await removeMemberAction({}, form({ userId: "user-3" }));
    expect(logged).toEqual([]);
  });

  it("logs leaving a workspace with the role I had, before going home", async () => {
    db.members.push({ userId: "user-3", role: "admin", partnerId: null });
    await expect(leaveWorkspaceAction({}, form())).rejects.toThrow("NEXT_REDIRECT");
    expect(logged).toEqual([expect.objectContaining({ event: "workspace.member.left", feature: "workspaces", workspace_id: "ws-1", from_role: "admin" })]);
    expectNoPeople();
  });
});
