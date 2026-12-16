import type * as Db from "@repo/db";
import { createLogger } from "@repo/log";
import { useLogger } from "@repo/log/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

// The customer contact actions with stand-ins around them: the session, the access check and the database.
// What is checked here is the business event each one logs once it has saved: the customer's id, never the
// contact's name, phone or email; and nothing when it saved nothing.

vi.mock("@/features/auth/require-session", () => ({ requireActionSession: async () => ({ user: { id: "user-1" } }) }));
vi.mock("@/features/organizations/require-organization-access", () => ({
  requireOrganizationAccess: async (_userId: string, id: string) => ({ id, workspaceId: "ws-1" }),
}));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
// A redirect throws, like Next's: the event must be logged before it.
vi.mock("@/features/navigation/redirect-from-action", () => ({
  redirectFromAction: async () => {
    throw new Error("NEXT_REDIRECT");
  },
}));
const db = vi.hoisted(() => ({ rows: [{ id: "contact-1" }] as unknown[] }));
vi.mock("@repo/db", async (importOriginal) => {
  const actual = await importOriginal<typeof Db>();
  // Any query chain, awaited, comes to `db.rows`.
  const chain = (): unknown =>
    new Proxy(() => undefined, {
      get: (_target, prop) => (prop === "then" ? (resolve: (rows: unknown[]) => void) => resolve(db.rows) : () => chain()),
    });
  return { ...actual, getDb: () => chain(), withAccess: (_userId: string, fn: () => Promise<unknown>) => fn() };
});

const { addContactAction, makePrimaryContactAction, removeContactAction, updateContactAction } = await import("./actions");

let logged: Record<string, unknown>[];
beforeEach(() => {
  db.rows = [{ id: "contact-1" }];
  logged = [];
  useLogger(createLogger({ write: (line) => void logged.push(JSON.parse(line)) }));
});

function form(entries: Record<string, string>) {
  const data = new FormData();
  for (const [name, value] of Object.entries(entries)) data.set(name, value);
  return data;
}

const contact = { customerId: "c-1", contactId: "contact-1", name: "Dana Levi", email: "dana@acme.example", phone: "050-1234567" };

function expectNothingPersonal() {
  const line = JSON.stringify(logged);
  for (const personal of ["Dana", "dana@", "1234567"]) expect(line).not.toContain(personal);
}

describe("customer contact events", () => {
  it("logs an added contact with the customer's id only", async () => {
    expect(await addContactAction({}, form(contact))).toEqual({});
    expect(logged).toEqual([
      expect.objectContaining({ severity: "INFO", event: "customer.contact.created", feature: "organizations", customer_id: "c-1", workspace_id: "ws-1" }),
    ]);
    expectNothingPersonal();
  });

  it("logs nothing for a contact form that doesn't pass", async () => {
    await addContactAction({}, form({ ...contact, name: "" }));
    await updateContactAction({}, form({ ...contact, name: "" }));
    expect(logged).toEqual([]);
  });

  it("logs an updated contact, before going back to the customer", async () => {
    await expect(updateContactAction({}, form(contact))).rejects.toThrow("NEXT_REDIRECT");
    expect(logged).toEqual([expect.objectContaining({ event: "customer.contact.updated", feature: "organizations", customer_id: "c-1" })]);
    expectNothingPersonal();
  });

  it("logs nothing when the contact to update is gone", async () => {
    db.rows = [];
    expect(await updateContactAction({}, form(contact))).toMatchObject({ error: expect.any(String) });
    expect(logged).toEqual([]);
  });

  it("logs a removed contact", async () => {
    await removeContactAction(form(contact));
    expect(logged).toEqual([expect.objectContaining({ event: "customer.contact.deleted", feature: "organizations", customer_id: "c-1" })]);
  });

  it("logs a changed primary contact, and nothing when the contact is gone", async () => {
    expect(await makePrimaryContactAction({}, form(contact))).toEqual({});
    db.rows = [];
    await makePrimaryContactAction({}, form(contact));
    expect(logged).toEqual([
      expect.objectContaining({ event: "customer.primary_contact.changed", feature: "organizations", customer_id: "c-1" }),
    ]);
  });
});
