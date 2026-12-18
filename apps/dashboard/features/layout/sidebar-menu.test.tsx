// @vitest-environment jsdom
import { cleanup, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { navFor } from "./nav";
import { SidebarMenu, type SidebarMenuProps } from "./sidebar-menu";

vi.mock("next/navigation", () => ({ usePathname: () => "/" }));
vi.mock("@repo/auth/components", () => ({ SignOutButton: ({ label }: { label: string }) => <button type="button">{label}</button> }));

afterEach(cleanup);

const props: SidebarMenuProps = {
  email: "ada@example.com",
  name: "Ada Lovelace",
  role: "admin",
  workspaceName: "Acme Solar",
  items: navFor("admin").map((item) => ({ ...item, label: item.labelKey })),
  theme: "light",
  locale: "en",
  labels: {
    menu: "Menu",
    nav: "Dashboard",
    language: "Language",
    openMenu: "Open menu",
    closeMenu: "Close menu",
    logOut: "Log out",
    theme: { label: "Theme", light: "Light", dark: "Dark", system: "System" },
  },
  switcherLabels: { label: "Acme Solar: switch workspace", otherWorkspace: "in another workspace", role: "Admin" },
};

const switcher = (name: string) => screen.getByRole("link", { name: `${name}: switch workspace` });

describe("SidebarMenu", () => {
  it("shows my role in the current workspace under its name", () => {
    render(<SidebarMenu {...props} />);

    expect(within(switcher("Acme Solar")).getByText("Admin")).toBeInTheDocument();
  });

  it("hides my role on a record from another workspace, where it isn't my role there", () => {
    render(
      <SidebarMenu
        {...props}
        workspaceName="Northwind"
        otherWorkspace
        switcherLabels={{ ...props.switcherLabels, label: "Northwind: switch workspace" }}
      />,
    );

    const link = switcher("Northwind");
    expect(within(link).getByText("in another workspace")).toBeInTheDocument();
    expect(within(link).queryByText("Admin")).not.toBeInTheDocument();
  });

  it("names the menu landmark", () => {
    render(<SidebarMenu {...props} />);

    expect(screen.getByRole("complementary", { name: "Menu" })).toBeInTheDocument();
  });

  it("names the nav with the label it is given (task 133)", () => {
    render(<SidebarMenu {...props} labels={{ ...props.labels, nav: "לוח הבקרה" }} />);

    expect(screen.getByRole("navigation", { name: "לוח הבקרה" })).toBeInTheDocument();
  });

  // Typed text keeps its own direction (task 096): in Hebrew an English workspace name or email would otherwise
  // be cut by the ellipsis at the wrong end.
  it("shows the workspace name in its own direction, in the switcher and the top bar", () => {
    render(<SidebarMenu {...props} />);

    expect(within(switcher("Acme Solar")).getByText("Acme Solar")).toHaveAttribute("dir", "auto");
    const names = screen.getAllByText("Acme Solar");
    expect(names.length).toBeGreaterThanOrEqual(2);
    for (const name of names) expect(name).toHaveAttribute("dir", "auto");
  });

  it("shows my email in its own direction", () => {
    render(<SidebarMenu {...props} />);

    const emails = screen.getAllByText("ada@example.com");
    expect(emails.length).toBeGreaterThanOrEqual(1);
    for (const email of emails) expect(email).toHaveAttribute("dir", "auto");
  });

  it("labels the log out button from the menu's messages", () => {
    render(<SidebarMenu {...props} labels={{ ...props.labels, logOut: "התנתקות" }} />);

    expect(screen.getAllByRole("button", { name: "התנתקות" }).length).toBeGreaterThanOrEqual(1);
    expect(screen.queryByRole("button", { name: "Log out" })).not.toBeInTheDocument();
  });
});
