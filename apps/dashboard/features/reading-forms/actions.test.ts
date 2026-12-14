import type * as Db from "@repo/db";
import { createLogger } from "@repo/log";
import { useLogger } from "@repo/log/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

// The reading form actions with stand-ins around them: the session and workspace, the admin check and the
// database. What is checked here is the business event each one logs once it has saved: ids and enums, never
// the form's name, description or a field's label; and nothing when it changed nothing.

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
/** The form's stored status; every select comes to one row (the form, its latest version, a field). */
const db = vi.hoisted(() => ({ status: "draft" }));
vi.mock("@repo/db", async (importOriginal) => {
  const actual = await importOriginal<typeof Db>();
  const chain = (): unknown =>
    new Proxy(() => undefined, {
      get: (_target, prop) =>
        prop === "then" ? (resolve: (rows: unknown[]) => void) => resolve([{ id: "form-1", status: db.status, position: 0 }]) : () => chain(),
    });
  return { ...actual, getDb: () => chain(), withAccess: (_userId: string, fn: () => Promise<unknown>) => fn() };
});

const { addFieldAction, archiveFormAction, createReadingFormAction, publishFormAction, removeFieldAction } = await import("./actions");

let logged: Record<string, unknown>[];
beforeEach(() => {
  db.status = "draft";
  logged = [];
  useLogger(createLogger({ write: (line) => void logged.push(JSON.parse(line)) }));
});

function form(entries: Record<string, string> = {}) {
  const data = new FormData();
  for (const [name, value] of Object.entries({ workspaceId: "ws-1", formId: "form-1", ...entries })) data.set(name, value);
  return data;
}

describe("reading form events", () => {
  it("logs a created form with its ids, never its name, before going to it", async () => {
    await expect(createReadingFormAction({}, form({ name: "Boiler check", description: "Monthly" }))).rejects.toThrow("NEXT_REDIRECT");
    expect(logged).toEqual([
      expect.objectContaining({ severity: "INFO", event: "reading_form.created", feature: "reading-forms", form_id: expect.any(String), workspace_id: "ws-1" }),
    ]);
    expect(JSON.stringify(logged)).not.toMatch(/Boiler|Monthly/);
  });

  it("logs nothing for a form without a name", async () => {
    await createReadingFormAction({}, form({ name: "" }));
    expect(logged).toEqual([]);
  });

  it("logs an added field with its type, never its label", async () => {
    expect(await addFieldAction({}, form({ label: "Pressure", type: "number", unit: "bar", required: "on" }))).toEqual({});
    expect(logged).toEqual([
      expect.objectContaining({ event: "reading_form.field.added", feature: "reading-forms", form_id: "form-1", workspace_id: "ws-1", field_type: "number", required: true }),
    ]);
    expect(JSON.stringify(logged)).not.toMatch(/Pressure|bar/);
  });

  it("logs a removed field", async () => {
    expect(await removeFieldAction({}, form({ fieldId: "field-1" }))).toEqual({});
    expect(logged).toEqual([expect.objectContaining({ event: "reading_form.field.removed", feature: "reading-forms", form_id: "form-1" })]);
  });

  it("logs a published form with the status it left and the one it got", async () => {
    expect(await publishFormAction({}, form())).toEqual({});
    expect(logged).toEqual([
      expect.objectContaining({ event: "reading_form.published", feature: "reading-forms", form_id: "form-1", workspace_id: "ws-1", from_status: "draft", to_status: "published" }),
    ]);
  });

  it("logs nothing for a change to a form that is no longer a draft", async () => {
    db.status = "published";
    await addFieldAction({}, form({ label: "Pressure", type: "number" }));
    await removeFieldAction({}, form({ fieldId: "field-1" }));
    await publishFormAction({}, form());
    expect(logged).toEqual([]);
  });

  it("logs an archived form, and nothing for one already archived", async () => {
    db.status = "published";
    expect(await archiveFormAction({}, form())).toEqual({});
    db.status = "archived";
    expect(await archiveFormAction({}, form())).toEqual({});
    expect(logged).toEqual([
      expect.objectContaining({ event: "reading_form.archived", feature: "reading-forms", form_id: "form-1", from_status: "published", to_status: "archived" }),
    ]);
  });
});
