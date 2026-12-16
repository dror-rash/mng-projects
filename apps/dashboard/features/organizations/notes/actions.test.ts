import type * as Db from "@repo/db";
import { createLogger } from "@repo/log";
import { useLogger } from "@repo/log/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

// The customer note actions with stand-ins around them: the session, the access check and the database. What
// is checked here is the business event each one logs once it has saved: the customer's id, never the note's
// text; and nothing for an empty note.

vi.mock("@/features/auth/require-session", () => ({ requireActionSession: async () => ({ user: { id: "user-1" } }) }));
vi.mock("@/features/organizations/require-organization-access", () => ({
  requireOrganizationAccess: async (_userId: string, id: string) => ({ id, workspaceId: "ws-1" }),
}));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("@repo/db", async (importOriginal) => {
  const actual = await importOriginal<typeof Db>();
  // Any query chain, awaited, comes to an empty list.
  const chain = (): unknown =>
    new Proxy(() => undefined, {
      get: (_target, prop) => (prop === "then" ? (resolve: (rows: unknown[]) => void) => resolve([]) : () => chain()),
    });
  return { ...actual, getDb: () => chain(), withAccess: (_userId: string, fn: () => Promise<unknown>) => fn() };
});

const { addNoteAction, deleteNoteAction } = await import("./actions");

let logged: Record<string, unknown>[];
beforeEach(() => {
  logged = [];
  useLogger(createLogger({ write: (line) => void logged.push(JSON.parse(line)) }));
});

function form(entries: Record<string, string>) {
  const data = new FormData();
  for (const [name, value] of Object.entries(entries)) data.set(name, value);
  return data;
}

describe("customer note events", () => {
  it("logs an added note with the customer's id, never its text", async () => {
    expect(await addNoteAction({}, form({ customerId: "c-1", body: "Gate code is 4471, ask for Moshe" }))).toEqual({});
    expect(logged).toEqual([
      expect.objectContaining({ severity: "INFO", event: "customer.note.created", feature: "organizations", customer_id: "c-1", workspace_id: "ws-1" }),
    ]);
    const line = JSON.stringify(logged);
    expect(line).not.toContain("4471");
    expect(line).not.toContain("Moshe");
  });

  it("logs nothing for an empty note", async () => {
    await addNoteAction({}, form({ customerId: "c-1", body: "" }));
    expect(logged).toEqual([]);
  });

  it("logs a deleted note", async () => {
    await deleteNoteAction(form({ customerId: "c-1", noteId: "note-1" }));
    expect(logged).toEqual([expect.objectContaining({ event: "customer.note.deleted", feature: "organizations", customer_id: "c-1" })]);
  });
});
