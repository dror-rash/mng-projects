import type * as Db from "@repo/db";
import { createLogger } from "@repo/log";
import { useLogger } from "@repo/log/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

// The partner actions with stand-ins around them: the session and workspace, the admin check and the
// database. What is checked here is the business event each one logs once it has saved: ids, never the
// partner company's name; and nothing when it changed nothing.

vi.mock("@/features/auth/require-session", () => ({ requireActionSession: async () => ({ user: { id: "user-1" } }) }));
vi.mock("@/features/workspaces/require-workspace", () => ({
  requireWorkspaceForAction: async () => ({ session: { user: { id: "user-1" } }, workspace: { id: "ws-1" } }),
}));
vi.mock("@/features/access/require-change", () => ({ requireAdmin: async () => undefined }));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
// A redirect throws, like Next's: the event must be logged before it.
vi.mock("@/features/navigation/redirect-from-action", () => ({
  redirectFromAction: async () => {
    throw new Error("NEXT_REDIRECT");
  },
}));
/** What an awaited query chain comes to, by its first call: the partner, then the customer, or the rows written. */
const db = vi.hoisted(() => ({ selected: [] as unknown[][], written: [] as unknown[] }));
vi.mock("@repo/db", async (importOriginal) => {
  const actual = await importOriginal<typeof Db>();
  const chain = (first?: string): unknown =>
    new Proxy(() => undefined, {
      get: (_target, prop) =>
        prop === "then"
          ? (resolve: (rows: unknown[]) => void) => resolve(first === "select" ? (db.selected.shift() ?? []) : db.written)
          : () => chain(first ?? String(prop)),
    });
  return { ...actual, getDb: () => chain(), withAccess: (_userId: string, fn: () => Promise<unknown>) => fn() };
});

const { assignCustomerAction, createPartnerAction, deletePartnerAction, unassignCustomerAction } = await import("./actions");

const PARTNER = { id: "partner-1", workspaceId: "ws-1" };

let logged: Record<string, unknown>[];
beforeEach(() => {
  db.selected = [[PARTNER], [{ id: "c-1" }]];
  db.written = [{ organizationId: "c-1" }];
  logged = [];
  useLogger(createLogger({ write: (line) => void logged.push(JSON.parse(line)) }));
});

function form(entries: Record<string, string>) {
  const data = new FormData();
  for (const [name, value] of Object.entries({ workspaceId: "ws-1", partnerId: "partner-1", ...entries })) data.set(name, value);
  return data;
}

describe("partner events", () => {
  it("logs a created partner by its ids, never its name, before going to it", async () => {
    await expect(createPartnerAction({}, form({ name: "Northwind Electric" }))).rejects.toThrow("NEXT_REDIRECT");
    expect(logged).toEqual([
      expect.objectContaining({ severity: "INFO", event: "partner.created", feature: "partners", partner_id: expect.any(String), workspace_id: "ws-1" }),
    ]);
    expect(JSON.stringify(logged)).not.toContain("Northwind");
  });

  it("logs nothing for a partner without a name", async () => {
    await createPartnerAction({}, form({ name: "" }));
    expect(logged).toEqual([]);
  });

  it("logs an assigned customer, and nothing for one already assigned or not offered", async () => {
    expect(await assignCustomerAction({}, form({ organizationId: "c-1" }))).toEqual({});
    db.selected = [[PARTNER], [{ id: "c-1" }]];
    db.written = [];
    await assignCustomerAction({}, form({ organizationId: "c-1" }));
    db.selected = [[PARTNER]];
    await assignCustomerAction({}, form({ organizationId: "" }));
    expect(logged).toEqual([
      expect.objectContaining({ event: "partner.customer.assigned", feature: "partners", partner_id: "partner-1", customer_id: "c-1", workspace_id: "ws-1" }),
    ]);
  });

  it("logs an unassigned customer, and nothing when it wasn't assigned", async () => {
    expect(await unassignCustomerAction({}, form({ organizationId: "c-1" }))).toEqual({});
    db.selected = [[PARTNER]];
    db.written = [];
    await unassignCustomerAction({}, form({ organizationId: "made-up" }));
    expect(logged).toEqual([
      expect.objectContaining({ event: "partner.customer.unassigned", feature: "partners", partner_id: "partner-1", customer_id: "c-1", workspace_id: "ws-1" }),
    ]);
    expect(JSON.stringify(logged)).not.toContain("made-up");
  });

  it("logs a deleted partner, before going back to the list", async () => {
    await expect(deletePartnerAction(form({}))).rejects.toThrow("NEXT_REDIRECT");
    expect(logged).toEqual([expect.objectContaining({ event: "partner.deleted", feature: "partners", partner_id: "partner-1", workspace_id: "ws-1" })]);
  });
});
