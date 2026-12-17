// @vitest-environment jsdom
import { cleanup, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";

import { MessagesProvider } from "@/features/language/messages-provider";

import { SubCompaniesSection } from "./sub-companies-section";

const English = ({ children }: { children: React.ReactNode }) => <MessagesProvider locale="en">{children}</MessagesProvider>;
const Hebrew = ({ children }: { children: React.ReactNode }) => <MessagesProvider locale="he">{children}</MessagesProvider>;

afterEach(cleanup);

describe("SubCompaniesSection", () => {
  it("shows each sub-company's site count beside its link", () => {
    render(
      <SubCompaniesSection
        parentId="acme"
        canAdd={false}
        subCompanies={[
          { id: "retail", name: "Acme Retail", status: "active", primaryContactName: null, siteCount: 1 },
          { id: "online", name: "Acme Online", status: "lead", primaryContactName: null, siteCount: 0 },
        ]}
      />,
      { wrapper: English },
    );

    const rows = within(screen.getByRole("region", { name: "Sub-companies" })).getAllByRole("listitem");
    expect(within(rows[0]!).getByRole("link", { name: "Acme Retail" })).toHaveProperty("pathname", "/customers/retail");
    expect(rows[0]!.textContent).toContain("1 site");
    expect(rows[1]!.textContent).toContain("No sites");
  });

  it("is in Hebrew on a Hebrew page, with names as they were typed", () => {
    render(
      <SubCompaniesSection
        parentId="acme"
        canAdd
        subCompanies={[{ id: "retail", name: "Acme Retail", status: "past", primaryContactName: null, siteCount: 3 }]}
      />,
      { wrapper: Hebrew },
    );

    const region = screen.getByRole("region", { name: "חברות בנות" });
    const row = within(region).getByRole("listitem");
    expect(within(row).getByRole("link", { name: "Acme Retail" })).toHaveAttribute("dir", "auto");
    expect(row.textContent).toContain("לשעבר");
    expect(row.textContent).toContain("3 אתרים");
    expect(within(region).getByRole("link", { name: "חברה בת חדשה" })).toBeTruthy();
  });
});
