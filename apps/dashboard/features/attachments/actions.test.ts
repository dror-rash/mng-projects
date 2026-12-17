import type * as Db from "@repo/db";
import { createLogger } from "@repo/log";
import { useLogger } from "@repo/log/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

// `startUploadAction` with stand-ins around it: the session, the project access check, the database,
// storage and the unfinished-uploads module (its own DB test covers it). What is checked here is the size
// limit it asks storage to sign into the upload URL (task 085), and that it clears stale uploads and refuses
// one too many unfinished ones (task 087); and that `finishUploadAction` doesn't confirm an upload whose
// record was cleared meanwhile. And the business event each action logs once it has saved: ids, the kind and
// the size, never the file's name or where it is stored.

vi.mock("@/features/auth/require-session", () => ({
  requireActionSession: async () => ({ user: { id: "user-1" } }),
}));
vi.mock("@/features/projects/require-project-access", () => ({
  requireProjectWorkAccess: async (_userId: string, projectId: string) => ({ id: projectId, workspaceId: "ws-1" }),
}));
vi.mock("@/features/visits/queries", () => ({ getProjectVisit: async () => ({ id: "visit-1" }) }));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));

const insert = vi.hoisted(() => vi.fn());
const pending = vi.hoisted(() => ({
  row: { id: "upload-1", workspaceId: "ws-1", projectId: "project-1", kind: "photo", storageKey: "ws-1/project-1/upload-1", contentType: "image/jpeg", fileName: "a.jpg" },
  confirmed: [] as { id: string }[],
  deleted: true,
}));
vi.mock("@repo/db", async (importOriginal) => {
  const actual = await importOriginal<typeof Db>();
  const fake = {
    insert: () => {
      insert();
      return { values: () => ({ onConflictDoNothing: () => ({ returning: async () => [{ id: "inserted" }] }) }) };
    },
    select: () => ({ from: () => ({ where: async () => [pending.row] }) }),
    update: () => ({ set: () => ({ where: () => ({ returning: async () => pending.confirmed }) }) }),
    delete: () => ({ where: async () => undefined }),
    execute: async () => ({ rows: [{ deleted: pending.deleted }] }),
  };
  // No transaction to open: `withAccess` just runs its function against the stand-in.
  return { ...actual, getDb: () => fake, withAccess: (_userId: string, fn: () => Promise<unknown>) => fn() };
});

const createUploadUrl = vi.hoisted(() => vi.fn());
const stat = vi.hoisted(() => vi.fn());
vi.mock("@repo/storage", () => ({
  createUploadUrl,
  objectKey: () => "ws-1/project-1/object",
  remove: vi.fn(),
  stat,
}));

const unfinished = vi.hoisted(() => ({ prepareUpload: vi.fn(), removeStaleObjects: vi.fn() }));
vi.mock("./unfinished-uploads", () => unfinished);

const { deleteAttachmentAction, finishUploadAction, startUploadAction } = await import("./actions");

const MB = 1024 * 1024;

function start(kind: string, contentType: string, visitId: string | null = null) {
  return startUploadAction({
    attachmentId: crypto.randomUUID(),
    projectId: "project-1",
    visitId,
    kind,
    fileName: "site.bin",
    contentType,
    size: 1000,
  });
}

let logged: Record<string, unknown>[];

beforeEach(() => {
  logged = [];
  useLogger(createLogger({ write: (line) => void logged.push(JSON.parse(line)) }));
  createUploadUrl.mockReset().mockResolvedValue({ url: "https://storage.example/upload", headers: { "x-test": "1" } });
  insert.mockReset();
  unfinished.prepareUpload.mockReset().mockResolvedValue({ staleKeys: [], refusal: null });
  unfinished.removeStaleObjects.mockReset().mockResolvedValue(undefined);
});

describe("startUploadAction", () => {
  it("asks storage to refuse photos over 20 MB", async () => {
    await start("photo", "image/jpeg", "visit-1");
    expect(createUploadUrl).toHaveBeenCalledWith(expect.objectContaining({ contentType: "image/jpeg", maxBytes: 20 * MB }));
  });

  it("asks storage to refuse files and reports over 50 MB", async () => {
    await start("file", "application/pdf");
    await start("report", "application/pdf");
    expect(createUploadUrl.mock.calls.map(([options]) => options.maxBytes)).toEqual([50 * MB, 50 * MB]);
  });

  it("returns the URL and the headers the browser must send", async () => {
    expect(await start("photo", "image/png")).toEqual({ ok: true, uploadUrl: "https://storage.example/upload", headers: { "x-test": "1" } });
  });
});

describe("startUploadAction and unfinished uploads", () => {
  it("clears the workspace's stale uploads before recording the new one, and removes their objects after", async () => {
    unfinished.prepareUpload.mockResolvedValue({ staleKeys: ["ws-1/project-1/a", "ws-1/project-2/b"], refusal: null });

    expect(await start("photo", "image/jpeg")).toMatchObject({ ok: true });

    expect(unfinished.prepareUpload).toHaveBeenCalledWith("user-1", { id: "project-1", workspaceId: "ws-1" });
    expect(unfinished.prepareUpload.mock.invocationCallOrder[0]).toBeLessThan(insert.mock.invocationCallOrder[0]!);
    expect(unfinished.removeStaleObjects).toHaveBeenCalledWith("ws-1", ["ws-1/project-1/a", "ws-1/project-2/b"]);
  });

  it("refuses one too many unfinished uploads with a message, recording and signing nothing", async () => {
    unfinished.prepareUpload.mockResolvedValue({ staleKeys: ["ws-1/project-1/a"], refusal: "attachments.errors.tooManyUploads" });

    expect(await start("photo", "image/jpeg")).toEqual({ ok: false, error: "attachments.errors.tooManyUploads" });

    expect(insert).not.toHaveBeenCalled();
    expect(createUploadUrl).not.toHaveBeenCalled();
    expect(unfinished.removeStaleObjects).toHaveBeenCalledWith("ws-1", ["ws-1/project-1/a"]);
  });

  it("checks the file's limits before clearing anything", async () => {
    expect(await start("photo", "text/plain")).toMatchObject({ ok: false });

    expect(unfinished.prepareUpload).not.toHaveBeenCalled();
  });
});

describe("finishUploadAction", () => {
  beforeEach(() => {
    stat.mockReset().mockResolvedValue({ size: 1000, contentType: "image/jpeg" });
  });

  it("confirms the upload when its record is still there", async () => {
    pending.confirmed = [{ id: "upload-1" }];

    expect(await finishUploadAction({ attachmentId: "upload-1" })).toEqual({ ok: true });
    expect(unfinished.removeStaleObjects).not.toHaveBeenCalled();
  });

  it("answers not found and removes the object when the record was cleared before the confirm", async () => {
    pending.confirmed = [];

    await expect(finishUploadAction({ attachmentId: "upload-1" })).rejects.toThrow("Not found");
    expect(unfinished.removeStaleObjects).toHaveBeenCalledWith("ws-1", ["ws-1/project-1/upload-1"]);
  });
});

describe("upload and attachment events", () => {
  beforeEach(() => {
    stat.mockReset().mockResolvedValue({ size: 2048, contentType: "image/jpeg" });
  });

  it("logs a started upload with its ids, kind and declared size, never the file's name or key", async () => {
    await start("photo", "image/jpeg", "visit-1");
    expect(logged).toEqual([
      expect.objectContaining({
        severity: "INFO",
        event: "attachment.upload.started",
        feature: "attachments",
        attachment_id: expect.any(String),
        project_id: "project-1",
        workspace_id: "ws-1",
        kind: "photo",
        size_bytes: 1000,
        on_visit: true,
      }),
    ]);
    const line = JSON.stringify(logged);
    expect(line).not.toContain("site.bin");
    expect(line).not.toContain("ws-1/project-1");
  });

  it("logs nothing for an upload refused by its limits or for too many unfinished ones", async () => {
    await start("photo", "text/plain");
    unfinished.prepareUpload.mockResolvedValue({ staleKeys: [], refusal: "attachments.errors.tooManyUploads" });
    await start("photo", "image/jpeg");
    expect(logged).toEqual([]);
  });

  it("logs a finished upload with its kind and stored size, never the file's name or key", async () => {
    pending.confirmed = [{ id: "upload-1" }];
    await finishUploadAction({ attachmentId: "upload-1" });
    expect(logged).toEqual([
      expect.objectContaining({
        event: "attachment.upload.finished",
        feature: "attachments",
        attachment_id: "upload-1",
        project_id: "project-1",
        workspace_id: "ws-1",
        kind: "photo",
        size_bytes: 2048,
      }),
    ]);
    const line = JSON.stringify(logged);
    expect(line).not.toContain("a.jpg");
    expect(line).not.toContain("ws-1/project-1");
  });

  it("logs nothing for an upload that didn't arrive", async () => {
    stat.mockResolvedValue(null);
    expect(await finishUploadAction({ attachmentId: "upload-1" })).toEqual({ ok: false, error: "attachments.errors.didntArrive" });
    expect(logged).toEqual([]);
  });

  it("refuses a stored file whose type isn't the one it was started with, and logs nothing", async () => {
    stat.mockResolvedValue({ size: 2048, contentType: "application/pdf" });
    expect(await finishUploadAction({ attachmentId: "upload-1" })).toEqual({ ok: false, error: "attachments.errors.notWhatItSaid" });
    expect(logged).toEqual([]);
  });

  it("logs a deleted attachment, and nothing when the database didn't delete it", async () => {
    const post = () => {
      const data = new FormData();
      data.set("projectId", "project-1");
      data.set("attachmentId", "upload-1");
      return deleteAttachmentAction(data);
    };
    pending.deleted = true;
    await post();
    pending.deleted = false;
    await expect(post()).rejects.toThrow("Not found");
    expect(logged).toEqual([
      expect.objectContaining({ event: "attachment.deleted", feature: "attachments", attachment_id: "upload-1", project_id: "project-1", workspace_id: "ws-1" }),
    ]);
  });
});
