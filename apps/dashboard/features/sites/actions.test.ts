import type * as Db from "@repo/db";
import { createLogger } from "@repo/log";
import { useLogger } from "@repo/log/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

// The site actions with stand-ins around them: the session, the access checks, the queries and the database.
// What is checked here is the business event each one logs once it has saved: ids only, never the site's
// name, address or access notes, or a contact's details; and nothing when it saved nothing.

vi.mock("@/features/auth/require-session", () => ({ requireActionSession: async () => ({ user: { id: "user-1" } }) }));
vi.mock("@/features/access/require-change", () => ({ requireSiteChange: async () => undefined }));
vi.mock("@/features/organizations/require-organization-access", () => ({
  requireOrganizationAccess: async (_userId: string, id: string) => ({ id, workspaceId: "ws-1" }),
}));
const queries = vi.hoisted(() => ({ projects: [] as string[] }));
vi.mock("./queries", () => ({
  getSiteForUser: async (_userId: string, id: string) => ({ id, organizationId: "c-1", workspaceId: "ws-1" }),
  listProjectsAtSite: async () => queries.projects,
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

const { addSiteContactAction, createSiteAction, deleteSiteAction, removeSiteContactAction, updateSiteAction, updateSiteContactAction } =
  await import("./actions");

let logged: Record<string, unknown>[];
beforeEach(() => {
  db.rows = [{ id: "contact-1" }];
  queries.projects = [];
  logged = [];
  useLogger(createLogger({ write: (line) => void logged.push(JSON.parse(line)) }));
});

function form(entries: Record<string, string>) {
  const data = new FormData();
  for (const [name, value] of Object.entries(entries)) data.set(name, value);
  return data;
}

const site = { customerId: "c-1", siteId: "site-1", name: "North Tower", address: "12 Herzl St", accessNotes: "Code 4471" };
const contact = { siteId: "site-1", contactId: "contact-1", name: "Dana Levi", email: "dana@acme.example", phone: "050-1234567" };

function expectNothingPersonal() {
  const line = JSON.stringify(logged);
  for (const personal of ["North", "Herzl", "4471", "Dana", "dana@", "1234567"]) expect(line).not.toContain(personal);
}

describe("site events", () => {
  it("logs a created site with its ids, before going to its page", async () => {
    await expect(createSiteAction({}, form(site))).rejects.toThrow("NEXT_REDIRECT");
    expect(logged).toEqual([
      expect.objectContaining({ severity: "INFO", event: "site.created", feature: "sites", site_id: expect.any(String), customer_id: "c-1", workspace_id: "ws-1" }),
    ]);
    expectNothingPersonal();
  });

  it("logs nothing for a site form that doesn't pass", async () => {
    await createSiteAction({}, form({ ...site, name: "" }));
    await updateSiteAction({}, form({ ...site, name: "" }));
    expect(logged).toEqual([]);
  });

  it("logs an updated site", async () => {
    await expect(updateSiteAction({}, form(site))).rejects.toThrow("NEXT_REDIRECT");
    expect(logged).toEqual([
      expect.objectContaining({ event: "site.updated", feature: "sites", site_id: "site-1", customer_id: "c-1", workspace_id: "ws-1" }),
    ]);
    expectNothingPersonal();
  });

  it("logs a deleted site, and nothing for one with projects at it", async () => {
    await expect(deleteSiteAction(form({ siteId: "site-1" }))).rejects.toThrow("NEXT_REDIRECT");
    queries.projects = ["Roof"];
    await expect(deleteSiteAction(form({ siteId: "site-1" }))).rejects.toThrow("Roof");
    expect(logged).toEqual([
      expect.objectContaining({ event: "site.deleted", feature: "sites", site_id: "site-1", customer_id: "c-1", workspace_id: "ws-1" }),
    ]);
  });

  it("logs site contact changes with the site's ids only", async () => {
    expect(await addSiteContactAction({}, form(contact))).toEqual({});
    await expect(updateSiteContactAction({}, form(contact))).rejects.toThrow("NEXT_REDIRECT");
    await removeSiteContactAction(form(contact));
    expect(logged.map((line) => line.event)).toEqual(["site.contact.created", "site.contact.updated", "site.contact.deleted"]);
    for (const line of logged) expect(line).toMatchObject({ feature: "sites", site_id: "site-1", workspace_id: "ws-1" });
    expectNothingPersonal();
  });

  it("logs nothing for a site contact that doesn't pass or is gone", async () => {
    await addSiteContactAction({}, form({ ...contact, name: "" }));
    db.rows = [];
    await updateSiteContactAction({}, form(contact));
    expect(logged).toEqual([]);
  });
});
