import type { Decorator, Meta, StoryObj } from "@storybook/react-vite";
import * as React from "react";

import { navFor } from "./nav";
import { SidebarMenu } from "./sidebar-menu";

const LABELS = { overview: "Overview", allProjects: "All projects", customers: "Customers" } as const;
const items = (role: Parameters<typeof navFor>[0]) => navFor(role).map((item) => ({ ...item, label: LABELS[item.labelKey] }));

/** Sets the page's theme on <html>, where the drawer's portal reads it too. The direction comes from the toolbar (`globals`). */
type PageOptions = { dark?: boolean };

/** Story parameters for the page: `parameters: page({ dark: true })`. */
const page = (options: PageOptions) => ({ page: options });

function onPage(): Decorator {
  return function Page(Story, { parameters }) {
    const { dark = false } = (parameters.page ?? {}) as PageOptions;
    React.useEffect(() => {
      document.documentElement.classList.toggle("dark", dark);
      return () => {
        document.documentElement.classList.remove("dark");
      };
    }, [dark]);
    return (
      <div className="min-h-[560px] bg-background text-foreground">
        <Story />
        <main className="p-6 lg:ps-65">
          <h1 className="text-2xl font-bold">Project Dashboard</h1>
        </main>
      </div>
    );
  };
}

/**
 * The dashboard's side menu (task 119). From 1024px it is the fixed column; narrower, the top bar with the
 * menu button. Storybook has no address, so no item is marked current here (see Components/Sidebar).
 */
const meta = {
  title: "Dashboard/SidebarMenu",
  component: SidebarMenu,
  parameters: { layout: "fullscreen" },
  args: {
    email: "ada@example.com",
    name: "Ada Lovelace",
    role: "admin",
    workspaceName: "Acme Solar",
    items: items("admin"),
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
  },
  decorators: [onPage()],
} satisfies Meta<typeof SidebarMenu>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Admin: Story = {};

/** Partners and workers don't see Customers (`navFor`). */
export const Partner: Story = {
  args: {
    role: "partner",
    items: items("partner"),
    switcherLabels: { label: "Acme Solar: switch workspace", otherWorkspace: "in another workspace", role: "Partner" },
  },
};

/** A record from another workspace: the switcher names it and says so. */
export const InAnotherWorkspace: Story = {
  args: {
    workspaceName: "Northwind Energy",
    otherWorkspace: true,
    switcherLabels: { label: "Northwind Energy: switch workspace", otherWorkspace: "in another workspace", role: "Admin" },
  },
};

/** No name: the avatar takes the email's first letter. */
export const WithoutName: Story = { args: { name: null } };

export const Dark: Story = { args: { theme: "dark" }, parameters: page({ dark: true }) };

/** The whole menu in Hebrew, its controls included (task 133). */
export const RightToLeft: Story = {
  args: {
    locale: "he",
    items: items("admin").map((item) => ({ ...item, label: { overview: "סקירה", allProjects: "כל הפרויקטים", customers: "לקוחות" }[item.labelKey] })),
    labels: {
      menu: "תפריט",
      nav: "לוח הבקרה",
      language: "שפה / Language",
      openMenu: "פתיחת התפריט",
      closeMenu: "סגירת התפריט",
      logOut: "התנתקות",
      theme: { label: "ערכת צבעים", light: "בהיר", dark: "כהה", system: "לפי המערכת" },
    },
  },
  globals: { direction: "rtl", language: "he" },
};

/** The switcher's text in Hebrew (task 099); switch the toolbar to right-to-left to see it in place. */
export const SwitcherInHebrew: Story = {
  args: { switcherLabels: { label: "Acme Solar: החלפת סביבת עבודה", otherWorkspace: "בסביבת עבודה אחרת", role: "מנהל" } },
};
