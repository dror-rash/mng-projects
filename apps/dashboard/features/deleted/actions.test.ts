import type * as Db from "@repo/db";
import { createLogger } from "@repo/log";
import { useLogger } from "@repo/log/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

// `restoreAction` with stand-ins around it: the session and the database. What is checked here is the
// business event it logs once an item is back: its kind and id; and nothing when it stays deleted.

vi.mock("@/features/auth/require-session", () => ({ requireActionSession: async () => ({ user: { id: "user-1" } }) }));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
/** The deleted item's row with its parents' `deleted_at` (every select), and what the writes return. */
const db = vi.hoisted(() => ({ row: {} as Record<string, unknown> | undefined }));
vi.mock("@repo/db", async (importOriginal) => {
  const actual = await importOriginal<typeof Db>();
  const answer = (first: string) => (first === "execute" ? { rows: [{ restored: true }] } : first === "select" ? (db.row ? [db.row] : []) : [{ id: "x" }]);
  const chain = (first?: string): unknown =>
    new Proxy(() => undefined, {
      get: (_target, prop) =>
        prop === "then" ? (resolve: (value: unknown) => void) => resolve(answer(first ?? "")) : () => chain(first ?? String(prop)),
    });
  return { ...actual, getDb: () => chain(), withAccess: (_userId: string, fn: () => Promise<unknown>) => fn() };
});

const { restoreAction } = await import("./actions");

let logged: Record<string, unknown>[];
beforeEach(() => {
  db.row = { projectDeletedAt: null, customerDeletedAt: null, siteDeletedAt: null, siteCompanyDeletedAt: null };
  logged = [];
  useLogger(createLogger({ write: (line) => void logged.push(JSON.parse(line)) }));
});

function restore(kind: string, id: string) {
  const data = new FormData();
  data.set("kind", kind);
  data.set("id", id);
  return restoreAction({}, data);
}

describe("restore events", () => {
  it("logs a restored item with its kind and id", async () => {
    expect(await restore("task", "task-1")).toEqual({});
    expect(await restore("project", "project-1")).toEqual({});
    expect(logged).toEqual([
      expect.objectContaining({ severity: "INFO", event: "record.restored", feature: "deleted", kind: "task", record_id: "task-1" }),
      expect.objectContaining({ event: "record.restored", feature: "deleted", kind: "project", record_id: "project-1" }),
    ]);
  });

  it("logs nothing for an item whose parent is still deleted, or one that can't be found", async () => {
    db.row = { projectDeletedAt: new Date() };
    expect(await restore("task", "task-1")).toMatchObject({ error: "deleted.errors.restoreProjectFirst" });
    db.row = undefined;
    await expect(restore("task", "made-up")).rejects.toThrow("Not found");
    await expect(restore("everything", "task-1")).rejects.toThrow("Not found");
    expect(logged).toEqual([]);
  });
});
