// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";

import { MessagesProvider } from "@/features/language/messages-provider";

import { AttachmentsSection } from "./attachments-section";

const Hebrew = ({ children }: { children: React.ReactNode }) => <MessagesProvider locale="he">{children}</MessagesProvider>;

const file = { id: "a3", kind: "file", fileName: "wiring-plan.pdf", sizeBytes: 1_240_000, uploaderName: "Avi Peretz", visitId: null, visitedOn: null, visitNotes: null, canDelete: false };

afterEach(cleanup);

describe("AttachmentsSection", () => {
  it("shows a file's size number-then-unit, left to right, on a Hebrew page (task 142)", () => {
    render(<AttachmentsSection projectId="p1" items={[file]} showVisits={false} locale="he" />, { wrapper: Hebrew });

    const size = screen.getByText("1.2 MB", { exact: true });
    expect(size).toHaveAttribute("dir", "ltr");
  });
});
