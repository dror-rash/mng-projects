import type * as Db from "@repo/db";
import { createLogger } from "@repo/log";
import { useLogger } from "@repo/log/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

// `createReadingAction` with stand-ins around it: the session, the project access check, the queries and the
// database. What is checked here is the business event it logs once it has recorded a reading: ids, never the
// values filled in; and nothing for a form sent again or one that doesn't pass.

vi.mock("@/features/auth/require-session", () => ({ requireActionSession: async () => ({ user: { id: "user-1" } }) }));
vi.mock("@/features/projects/require-project-access", () => ({
  requireProjectWorkAccess: async (_userId: string, id: string) => ({ id, workspaceId: "ws-1" }),
}));
vi.mock("@/features/visits/queries", () => ({ getProjectVisit: async (_userId: string, _projectId: string, id: string) => ({ id }) }));
/** `isMyReading`'s answers, in turn (then false). */
const queries = vi.hoisted(() => ({ mine: [] as boolean[], version: { versionId: "version-1", fields: [] as unknown[] } as unknown }));
vi.mock("./queries", () => ({ isMyReading: async () => queries.mine.shift() ?? false, getOpenFormVersion: async () => queries.version }));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
// A redirect throws, like Next's: the event must be logged before it.
vi.mock("@/features/navigation/redirect-from-action", () => ({
  redirectFromAction: async () => {
    throw new Error("NEXT_REDIRECT");
  },
}));
const db = vi.hoisted(() => ({ inserted: [] as unknown[] }));
vi.mock("@repo/db", async (importOriginal) => {
  const actual = await importOriginal<typeof Db>();
  // Any query chain, awaited, comes to the inserted rows.
  const chain = (): unknown =>
    new Proxy(() => undefined, {
      get: (_target, prop) => (prop === "then" ? (resolve: (rows: unknown[]) => void) => resolve(db.inserted) : () => chain()),
    });
  return { ...actual, getDb: () => chain(), withAccess: (_userId: string, fn: () => Promise<unknown>) => fn() };
});

const { createReadingAction } = await import("./actions");

const READING = "0b6e7a52-3c1d-4f6e-9a7b-2d4c5e6f7a8b";

let logged: Record<string, unknown>[];
beforeEach(() => {
  queries.mine = [];
  queries.version = { versionId: "version-1", fields: [] };
  db.inserted = [{ id: READING }];
  logged = [];
  useLogger(createLogger({ write: (line) => void logged.push(JSON.parse(line)) }));
});

function post() {
  const data = new FormData();
  for (const [name, value] of Object.entries({ projectId: "project-1", visitId: "visit-1", readingId: READING, versionId: "version-1" })) {
    data.set(name, value);
  }
  return createReadingAction({}, data);
}

describe("reading events", () => {
  it("logs a recorded reading with its ids, before going to it", async () => {
    await expect(post()).rejects.toThrow("NEXT_REDIRECT");
    expect(logged).toEqual([
      expect.objectContaining({
        severity: "INFO",
        event: "reading.created",
        feature: "readings",
        reading_id: READING,
        visit_id: "visit-1",
        project_id: "project-1",
        workspace_id: "ws-1",
        form_version_id: "version-1",
      }),
    ]);
  });

  it("logs nothing for a reading sent again", async () => {
    queries.mine = [true];
    await expect(post()).rejects.toThrow("NEXT_REDIRECT");
    // Sent twice at once: the other send recorded it.
    queries.mine = [false, true];
    db.inserted = [];
    await expect(post()).rejects.toThrow("NEXT_REDIRECT");
    expect(logged).toEqual([]);
  });

  it("logs nothing for a form that can't be filled", async () => {
    queries.version = null;
    expect(await post()).toMatchObject({ error: expect.any(String) });
    expect(logged).toEqual([]);
  });
});
