import { createLogger } from "@repo/log";
import { useLogger } from "@repo/log/server";
import type * as Storage from "@repo/storage";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { removeStaleObjects } from "./unfinished-uploads";

// The storage boundary is the only mock: a fake bucket that removes or fails.
const remove = vi.hoisted(() => vi.fn());
vi.mock("@repo/storage", async (importOriginal) => ({ ...(await importOriginal<typeof Storage>()), remove }));

let logged: Record<string, unknown>[];
beforeEach(() => {
  remove.mockReset();
  logged = [];
  useLogger(createLogger({ write: (line) => void logged.push(JSON.parse(line)) }));
});

describe("removeStaleObjects", () => {
  it("logs failed removals as one error with counts and a stack, never the object names or the storage error", async () => {
    remove.mockResolvedValueOnce(undefined).mockRejectedValue(new Error("No such object: app-files/ws-1/p-1/obj-2"));

    await expect(removeStaleObjects("ws-1", ["ws-1/p-1/obj-1", "ws-1/p-1/obj-2", "ws-1/p-1/obj-3"])).resolves.toBeUndefined();

    expect(logged).toHaveLength(1);
    expect(logged[0]).toMatchObject({ severity: "ERROR", event: "attachments.stale_cleanup.failed", failed: 2, total: 3 });
    expect(String(logged[0]?.message)).toMatch(/\n\s+at /);
    const line = JSON.stringify(logged[0]);
    expect(line).not.toContain("obj-");
    expect(line).not.toContain("No such object");
  });

  it("warns with a count when keys outside the workspace are skipped", async () => {
    remove.mockResolvedValue(undefined);

    await removeStaleObjects("ws-1", ["ws-2/p-1/obj-1", "ws-1/p-1/obj-2"]);

    expect(remove).toHaveBeenCalledExactlyOnceWith("ws-1/p-1/obj-2");
    expect(logged).toEqual([expect.objectContaining({ severity: "WARNING", event: "attachments.stale_cleanup.skipped", skipped: 1 })]);
  });
});
