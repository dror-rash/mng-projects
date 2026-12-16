import type * as Db from "@repo/db";
import { createLogger } from "@repo/log";
import { useLogger } from "@repo/log/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

// The customer actions with stand-ins around them: the session and workspace, the access checks, the queries
// and the database. What is checked here is the business event each one logs once it has saved: ids and
// enums only, never what the customer is called or how to reach them; and nothing when it saved nothing.

vi.mock("@/features/auth/require-session", () => ({ requireActionSession: async () => ({ user: { id: "user-1" } }) }));
vi.mock("@/features/workspaces/require-workspace", () => ({
  requireWorkspaceForAction: async () => ({ session: { user: { id: "user-1" } }, workspace: { id: "ws-1" } }),
}));
vi.mock("@/features/access/require-change", () => ({ requireAdmin: async () => undefined }));
vi.mock("./require-organization-access", () => ({
  requireOrganizationAccess: async (_userId: string, id: string) => ({
    id,
    workspaceId: "ws-1",
    name: "Acme Ltd",
    parentId: null,
    hasSubCompanies: false,
  }),
}));
const queries = vi.hoisted(() => ({ subCompanies: [] as unknown[], projects: [] as unknown[] }));
vi.mock("./queries", () => ({
  isParentChoice: async () => true,
  listProjectsOfCustomer: async () => queries.projects,
  listSubCompanies: async () => queries.subCompanies,
}));
vi.mock("@/features/sites/queries", () => ({ listParentProjectsAtSitesOf: async () => [] }));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
// A redirect throws, like Next's: the event must be logged before it.
vi.mock("@/features/navigation/redirect-from-action", () => ({
  redirectFromAction: async () => {
    throw new Error("NEXT_REDIRECT");
  },
}));
vi.mock("@repo/db", async (importOriginal) => {
  const actual = await importOriginal<typeof Db>();
  // Any query chain, awaited, comes to an empty list.
  const chain = (): unknown =>
    new Proxy(() => undefined, {
      get: (_target, prop) => (prop === "then" ? (resolve: (rows: unknown[]) => void) => resolve([]) : () => chain()),
    });
  return { ...actual, getDb: () => chain(), withAccess: (_userId: string, fn: () => Promise<unknown>) => fn() };
});

const { createCustomerAction, deleteCustomerAction, updateCustomerAction } = await import("./actions");

let logged: Record<string, unknown>[];
beforeEach(() => {
  queries.subCompanies = [];
  queries.projects = [];
  logged = [];
  useLogger(createLogger({ write: (line) => void logged.push(JSON.parse(line)) }));
});

function form(entries: Record<string, string>) {
  const data = new FormData();
  for (const [name, value] of Object.entries(entries)) data.set(name, value);
  return data;
}

const customer = { name: "Acme Ltd", status: "active", email: "boss@acme.example", phone: "050-1234567", address: "1 Main St" };

describe("customer events", () => {
  it("logs a created customer with its ids and status, before going to its page", async () => {
    await expect(createCustomerAction({}, form({ workspaceId: "ws-1", ...customer }))).rejects.toThrow("NEXT_REDIRECT");
    expect(logged).toHaveLength(1);
    expect(logged[0]).toMatchObject({ severity: "INFO", event: "customer.created", feature: "organizations", workspace_id: "ws-1", status: "active" });
    expect(logged[0]?.customer_id).toEqual(expect.any(String));
    const line = JSON.stringify(logged[0]);
    for (const personal of ["Acme", "boss", "1234567", "Main St"]) expect(line).not.toContain(personal);
  });

  it("logs nothing for a customer form that doesn't pass", async () => {
    expect(await createCustomerAction({}, form({ workspaceId: "ws-1", name: "" }))).toMatchObject({ error: expect.any(String) });
    expect(logged).toEqual([]);
  });

  it("logs an updated customer", async () => {
    await expect(updateCustomerAction({}, form({ customerId: "c-1", ...customer }))).rejects.toThrow("NEXT_REDIRECT");
    expect(logged).toEqual([
      expect.objectContaining({ event: "customer.updated", feature: "organizations", customer_id: "c-1", workspace_id: "ws-1", status: "active" }),
    ]);
    expect(JSON.stringify(logged)).not.toContain("Acme");
  });

  it("logs a deleted customer", async () => {
    await expect(deleteCustomerAction(form({ customerId: "c-1" }))).rejects.toThrow("NEXT_REDIRECT");
    expect(logged).toEqual([
      expect.objectContaining({ event: "customer.deleted", feature: "organizations", customer_id: "c-1", workspace_id: "ws-1" }),
    ]);
  });

  it("logs nothing when a customer in use stays", async () => {
    queries.projects = [{ id: "p-1" }];
    await expect(deleteCustomerAction(form({ customerId: "c-1" }))).rejects.toThrow("NEXT_REDIRECT");
    expect(logged).toEqual([]);
  });
});
