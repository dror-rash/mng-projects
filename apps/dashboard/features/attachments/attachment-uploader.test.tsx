// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";

import { MessagesProvider } from "@/features/language/messages-provider";

import { AttachmentUploader } from "./attachment-uploader";

const actions = vi.hoisted(() => ({ startUploadAction: vi.fn(), finishUploadAction: vi.fn() }));
vi.mock("./actions", () => actions);
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: vi.fn() }) }));

const English = ({ children }: { children: React.ReactNode }) => <MessagesProvider locale="en">{children}</MessagesProvider>;
const Hebrew = ({ children }: { children: React.ReactNode }) => <MessagesProvider locale="he">{children}</MessagesProvider>;

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe("AttachmentUploader", () => {
  it("sends the file to the signed URL with exactly the headers the server signed, size range included", async () => {
    const headers = {
      "Content-Type": "image/jpeg",
      "x-goog-if-generation-match": "0",
      "x-goog-content-length-range": "0,20971520",
    };
    actions.startUploadAction.mockResolvedValue({ ok: true, uploadUrl: "https://storage.example/upload", headers });
    actions.finishUploadAction.mockResolvedValue({ ok: true });
    const fetch = vi.fn().mockResolvedValue(new Response(null, { status: 200 }));
    vi.stubGlobal("fetch", fetch);

    render(<AttachmentUploader visitId={null} kinds={["photo"]} />, { wrapper: English });
    const photo = new File(["jpeg bytes"], "site.jpg", { type: "image/jpeg" });
    await userEvent.upload(screen.getByLabelText("Add photos"), photo);

    expect(await screen.findByText("Added site.jpg")).toBeInTheDocument();
    expect(fetch).toHaveBeenCalledWith("https://storage.example/upload", { method: "PUT", headers, body: photo });
  });

  it("shows the server's refusal in the page's language", async () => {
    actions.startUploadAction.mockResolvedValue({ ok: false, error: "attachments.errors.fileSize" });

    render(<AttachmentUploader visitId={null} kinds={["file"]} />, { wrapper: Hebrew });
    await userEvent.upload(screen.getByLabelText("הוספת קבצים"), new File(["x"], "big.pdf", { type: "application/pdf" }));

    expect(await screen.findByRole("alert")).toHaveTextContent("קובץ יכול להיות עד 50 MB");
  });
});
