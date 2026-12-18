// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";

import { MessagesProvider } from "@/features/language/messages-provider";

import { ReportsSection } from "./reports-section";

const Hebrew = ({ children }: { children: React.ReactNode }) => <MessagesProvider locale="he">{children}</MessagesProvider>;

const report = { id: "r2", fileName: "handover-summary.docx", sizeBytes: 86_000, uploaderName: "Rina Cohen", uploadedAt: new Date("2026-10-28T14:00:00Z"), canDelete: false };

afterEach(cleanup);

describe("ReportsSection", () => {
  it("shows a report's size number-then-unit, left to right, on a Hebrew page (task 142)", () => {
    render(<ReportsSection projectId="p1" reports={[report]} locale="he" />, { wrapper: Hebrew });

    const size = screen.getByText("84 KB", { exact: true });
    expect(size).toHaveAttribute("dir", "ltr");
  });
});
