import { parseLocale } from "@repo/i18n";
import { parseTheme, THEME_COOKIE } from "@repo/ui/theme";
import { getLocale, getTranslations } from "next-intl/server";
import { cookies } from "next/headers";

import { workspaceRoleLabelKey } from "@/features/access/roles";
import { chooseLanguageAction } from "@/features/language/actions";

import { navFor } from "./nav";
import { type AppSidebarProps, SidebarMenu } from "./sidebar-menu";

export type { AppSidebarProps };

/** `SidebarMenu` with the theme, the language and the messages read on the server. */
export async function AppSidebar(props: AppSidebarProps) {
  const theme = parseTheme((await cookies()).get(THEME_COOKIE)?.value);
  const [locale, nav, menu, ui, themeText, switcher, roleText] = await Promise.all([
    getLocale(),
    getTranslations("nav"),
    getTranslations("menu"),
    getTranslations("ui.languageSwitch"),
    getTranslations("ui.themeToggle"),
    getTranslations("workspaceSwitcher"),
    getTranslations("role"),
  ]);
  const items = navFor(props.role).map((item) => ({ ...item, label: nav(item.labelKey) }));

  return (
    <SidebarMenu
      {...props}
      items={items}
      theme={theme}
      locale={parseLocale(locale)}
      saveLanguage={chooseLanguageAction}
      labels={{
        menu: menu("label"),
        nav: menu("nav"),
        language: ui("label"),
        openMenu: menu("open"),
        closeMenu: menu("close"),
        logOut: menu("logOut"),
        theme: { label: themeText("label"), light: themeText("light"), dark: themeText("dark"), system: themeText("system") },
      }}
      switcherLabels={{
        label: switcher("label", { name: props.workspaceName }),
        otherWorkspace: switcher("otherWorkspace"),
        role: roleText(workspaceRoleLabelKey(props.role)),
      }}
    />
  );
}
