import type * as Storage from "@repo/storage";
import { createLogger } from "@repo/log";
import { useLogger } from "@repo/log/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { removeWorkspaceFiles } from "./workspace-files";

// The storage boundary is the only mock: a fake bucket that removes or fails.
const removePrefix = vi.hoisted(() => vi.fn());
vi.mock("@repo/storage", async (importOriginal) => ({ ...(await importOriginal<typeof Storage>()), removePrefix }));

let logged: Record<string, unknown>[];
beforeEach(() => {
  removePrefix.mockReset();
  logged = [];
  useLogger(createLogger({ write: (line) => void logged.push(JSON.parse(line)) }));
});

describe("removeWorkspaceFiles", () => {
  it("removes the deleted workspace's folder, and only that one", async () => {
    removePrefix.mockResolvedValue(undefined);
    await removeWorkspaceFiles("ws-1");
    expect(removePrefix).toHaveBeenCalledExactlyOnceWith("ws-1/");
    expect(logged).toEqual([]);
  });

  it("doesn't fail the delete when storage does, and logs the workspace id without the error's paths", async () => {
    removePrefix.mockRejectedValue(Object.assign(new Error("No such object: app-files/ws-1/p-1/0b6e…"), { code: 503 }));
    await expect(removeWorkspaceFiles("ws-1")).resolves.toBeUndefined();
    expect(logged).toHaveLength(1);
    expect(logged[0]).toMatchObject({ severity: "ERROR", event: "workspace.files.delete.failed", workspace_id: "ws-1", code: 503 });
    // A stack from here, for Error Reporting, but not the storage error's message.
    expect(String(logged[0]?.message)).toMatch(/\n\s+at /);
    const line = JSON.stringify(logged[0]);
    expect(line).not.toContain("p-1");
    expect(line).not.toContain("No such object");
  });

  it("logs an id that isn't one instead of failing the delete, without touching storage", async () => {
    await expect(removeWorkspaceFiles("")).resolves.toBeUndefined();
    await expect(removeWorkspaceFiles("ws/1")).resolves.toBeUndefined();
    expect(removePrefix).not.toHaveBeenCalled();
    expect(logged).toHaveLength(2);
  });
});
