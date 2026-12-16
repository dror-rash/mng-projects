import type * as Db from "@repo/db";
import { schema } from "@repo/db";
import type * as React from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";

/**
 * One test = one request. React's `cache()` only memoizes inside a server render, so here it is replaced
 * by a memo that every test starts empty, the way each request starts with an empty cache.
 */
const requestCaches = vi.hoisted(() => [] as Map<string, unknown>[]);
vi.mock("react", async (importOriginal) => ({
  ...(await importOriginal<typeof React>()),
  cache: <A extends unknown[], R>(fn: (...args: A) => R) => {
    const memo = new Map<string, R>();
    requestCaches.push(memo as Map<string, unknown>);
    return (...args: A) => {
      const key = JSON.stringify(args);
      if (!memo.has(key)) memo.set(key, fn(...args));
      return memo.get(key)!;
    };
  },
}));

const session = { user: { id: "user-1", name: "Dana" } };
const getSession = vi.hoisted(() => vi.fn());
vi.mock("@repo/auth/server", () => ({ getSession }));

vi.mock("next/headers", () => ({
  cookies: async () => ({ get: () => undefined }),
  headers: async () => new Headers(),
}));
vi.mock("next/navigation", () => ({ redirect: vi.fn() }));

/** A stand-in database: counts membership queries and answers them from `membershipRows`. */
const db = vi.hoisted(() => ({
  membershipQueries: 0,
  membershipRows: [] as unknown[][],
  orderBy: [] as unknown[],
}));
vi.mock("@repo/db", async (importOriginal) => {
  const actual = await importOriginal<typeof Db>();
  function chain(result: () => unknown): unknown {
    return new Proxy(() => {}, {
      get: (_target, prop) => {
        if (prop === "then") {
          return (resolve: (value: unknown) => void, reject: (error: unknown) => void) =>
            Promise.resolve().then(result).then(resolve, reject);
        }
        if (prop === "orderBy") {
          return (...args: unknown[]) => {
            db.orderBy = args;
            return chain(result);
          };
        }
        return () => chain(result);
      },
    });
  }
  const fake = {
    select: () =>
      chain(() => {
        db.membershipQueries += 1;
        // Answers in turn, then keeps answering with the last one.
        return (db.membershipRows.length > 1 ? db.membershipRows.shift() : db.membershipRows[0]) ?? [];
      }),
    execute: async () => ({ rows: [] }),
  };
  // No transaction to open: `withAccess` just runs its function against the stand-in.
  return { ...actual, getDb: () => fake, withAccess: (_userId: string, fn: () => Promise<unknown>) => fn() };
});

const { createLogger } = await import("@repo/log");
const { log, runWithRequestContext, useLogger } = await import("@repo/log/server");
const { listMemberships } = await import("./queries");
const { requireWorkspace, requireWorkspaceForAction } = await import("./require-workspace");

function membership(workspaceId: string, name: string, joinedAt = new Date("2026-01-01")) {
  return { workspaceId, role: "admin", partnerId: null, joinedAt, name };
}

beforeEach(() => {
  for (const memo of requestCaches) memo.clear();
  getSession.mockReset().mockResolvedValue(session);
  db.membershipQueries = 0;
  db.membershipRows = [];
});

describe("request-scoped lookups", () => {
  it("looks up the session and the memberships once per page load", async () => {
    db.membershipRows = [[membership("ws-1", "Dana's workspace")]];

    await requireWorkspace("/");
    await requireWorkspace("/");
    await listMemberships(session.user.id);

    expect(getSession).toHaveBeenCalledTimes(1);
    expect(db.membershipQueries).toBe(1);
  });

  it("checks a form's workspace with the same request's session and memberships", async () => {
    db.membershipRows = [[membership("ws-1", "Dana's workspace")]];
    const form = new FormData();
    form.set("workspaceId", "ws-1");

    await requireWorkspace("/");
    await requireWorkspaceForAction(form);

    expect(getSession).toHaveBeenCalledTimes(1);
    expect(db.membershipQueries).toBe(1);
  });

  it("reads the memberships again after creating the first workspace, so it isn't stale", async () => {
    db.membershipRows = [[], [membership("personal-user-1", "Dana's workspace")]];

    const { workspace } = await requireWorkspace("/");
    const memberships = await listMemberships(session.user.id);

    expect(workspace.id).toBe("personal-user-1");
    expect(memberships.map((m) => m.workspaceId)).toEqual(["personal-user-1"]);
    expect(db.membershipQueries).toBe(2);
  });

  it("orders memberships by join time, then by workspace id", async () => {
    await listMemberships(session.user.id);

    const columns = db.orderBy.map((order) => (order as { queryChunks: unknown[] }).queryChunks.find((c) => c !== undefined && typeof c === "object" && "name" in (c as object)));
    expect(columns).toEqual([schema.workspaceMember.joinedAt, schema.workspaceMember.workspaceId]);
  });
});

describe("log context", () => {
  /** Runs `fn` as one request and returns the line `log.info` writes at its end. */
  async function lineAfter(fn: () => Promise<unknown>): Promise<Record<string, unknown>> {
    const lines: Record<string, unknown>[] = [];
    useLogger(createLogger({ write: (l) => lines.push(JSON.parse(l)) }));
    await runWithRequestContext({ requestId: "r1" }, async () => {
      await fn();
      log.info("done");
    });
    return lines[0] ?? {};
  }

  it("records my role in the current workspace for the request's log lines, never who I am", async () => {
    db.membershipRows = [[{ ...membership("ws-1", "Dana's workspace"), role: "worker" }]];

    const line = await lineAfter(() => requireWorkspace("/"));

    expect(line.user_role).toBe("worker");
    expect(JSON.stringify(line)).not.toMatch(/user-1|Dana/);
  });

  it("records my role in the form's workspace for an action", async () => {
    db.membershipRows = [[{ ...membership("ws-1", "Dana's workspace"), role: "auditor" }]];
    const form = new FormData();
    form.set("workspaceId", "ws-1");

    const line = await lineAfter(() => requireWorkspaceForAction(form));

    expect(line.user_role).toBe("auditor");
  });
});
