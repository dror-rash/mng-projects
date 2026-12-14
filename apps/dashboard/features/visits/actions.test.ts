import type * as Db from "@repo/db";
import { createLogger } from "@repo/log";
import { useLogger } from "@repo/log/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

// The visit actions with stand-ins around them: the session, the project access check, the queries and the
// database. What is checked here is the business event each one logs once it has saved: ids and a count of
// who was there, never who they were or the notes; nothing for a form sent again, or one that doesn't pass.

vi.mock("@/features/auth/require-session", () => ({ requireActionSession: async () => ({ user: { id: "user-1" } }) }));
vi.mock("@/features/projects/require-project-access", () => ({
  requireProjectWorkAccess: async (_userId: string, id: string) => ({ id, workspaceId: "ws-1" }),
}));
vi.mock("@/features/workspaces/members", () => ({ isAssignable: async () => true }));
vi.mock("./queries", () => ({ getProjectVisit: async (_userId: string, _projectId: string, id: string) => ({ id, canChange: true }) }));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
// A redirect throws, like Next's: the event must be logged before it.
vi.mock("@/features/navigation/redirect-from-action", () => ({
  redirectFromAction: async () => {
    throw new Error("NEXT_REDIRECT");
  },
}));
/** What an awaited query chain comes to, by its first call: `insert`, `select`, `execute`… */
const db = vi.hoisted(() => ({ answers: {} as Record<string, unknown> }));
vi.mock("@repo/db", async (importOriginal) => {
  const actual = await importOriginal<typeof Db>();
  const chain = (first?: string): unknown =>
    new Proxy(() => undefined, {
      get: (_target, prop) =>
        prop === "then" ? (resolve: (value: unknown) => void) => resolve(db.answers[first ?? ""] ?? []) : () => chain(first ?? String(prop)),
    });
  return { ...actual, getDb: () => chain(), withAccess: (_userId: string, fn: () => Promise<unknown>) => fn() };
});

const { createVisitAction, deleteVisitAction, updateVisitAction } = await import("./actions");

let logged: Record<string, unknown>[];
beforeEach(() => {
  db.answers = { insert: [{ id: VISIT }], select: [{ id: VISIT }], execute: { rows: [{ deleted: true }] } };
  logged = [];
  useLogger(createLogger({ write: (line) => void logged.push(JSON.parse(line)) }));
});

const VISIT = "0b6e7a52-3c1d-4f6e-9a7b-2d4c5e6f7a8b";

function visitForm(entries: Record<string, string> = {}) {
  const data = new FormData();
  for (const [name, value] of Object.entries({ projectId: "project-1", visitId: VISIT, visitedOn: "2024-03-01", notes: "Dog in the yard", ...entries })) {
    data.set(name, value);
  }
  data.append("memberIds", "member-a");
  data.append("memberIds", "member-b");
  return data;
}

describe("visit events", () => {
  it("logs a recorded visit with its ids and how many were there, before going to it", async () => {
    await expect(createVisitAction({}, visitForm())).rejects.toThrow("NEXT_REDIRECT");
    expect(logged).toEqual([
      expect.objectContaining({ severity: "INFO", event: "visit.created", feature: "visits", visit_id: VISIT, project_id: "project-1", workspace_id: "ws-1", member_count: 2 }),
    ]);
    const line = JSON.stringify(logged);
    for (const other of ["member-a", "member-b", "Dog", "user-1"]) expect(line).not.toContain(other);
  });

  it("logs nothing for a visit form sent again, which records nothing", async () => {
    db.answers.insert = [];
    await expect(createVisitAction({}, visitForm())).rejects.toThrow("NEXT_REDIRECT");
    expect(logged).toEqual([]);
  });

  it("logs nothing for a visit form that doesn't pass", async () => {
    await createVisitAction({}, visitForm({ visitedOn: "" }));
    await updateVisitAction({}, visitForm({ visitedOn: "" }));
    expect(logged).toEqual([]);
  });

  it("logs an updated visit", async () => {
    await expect(updateVisitAction({}, visitForm())).rejects.toThrow("NEXT_REDIRECT");
    expect(logged).toEqual([
      expect.objectContaining({ event: "visit.updated", feature: "visits", visit_id: VISIT, project_id: "project-1", member_count: 2 }),
    ]);
  });

  it("logs a deleted visit, and nothing when the database didn't delete it", async () => {
    await expect(deleteVisitAction(visitForm())).rejects.toThrow("NEXT_REDIRECT");
    db.answers.execute = { rows: [{ deleted: false }] };
    await expect(deleteVisitAction(visitForm())).rejects.toThrow("Not found");
    expect(logged).toEqual([expect.objectContaining({ event: "visit.deleted", feature: "visits", visit_id: VISIT, project_id: "project-1" })]);
  });
});
