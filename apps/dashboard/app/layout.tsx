import { localeDir, parseLocale } from "@repo/i18n";
import { cn } from "@repo/ui/lib/utils";
import { parseTheme, systemThemeScript, THEME_COOKIE, themeClass } from "@repo/ui/theme";
import type { Metadata } from "next";
import { Heebo } from "next/font/google";
import { getLocale, getTranslations } from "next-intl/server";
import { cookies } from "next/headers";
import type { ReactNode } from "react";

import { ClientMessages } from "@/features/language/client-messages";

import "./globals.css";

// Hebrew text is set in Heebo (ADR-0011, task 096): downloaded at build time and served from this app, so a page
// makes no request to Google. Its variable starts the `font-sans` stack (theme.css) only when the page is in Hebrew.
// Not preloaded, so English pages never download it; Hebrew pages load it from the CSS (display: swap).
const heebo = Heebo({ subsets: ["hebrew", "latin"], variable: "--font-hebrew", display: "swap", preload: false });

/** The tab's title in the page's language (task 133): a page's own title, then " · Waypoint". */
export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("meta");
  return { title: { template: t("template"), default: t("default") } };
}

export default async function RootLayout({ children }: { children: ReactNode }) {
  const theme = parseTheme((await cookies()).get(THEME_COOKIE)?.value);
  // The language i18n/request.ts picked, parsed again so only "en" or "he" reaches the attributes.
  const locale = parseLocale(await getLocale());

  return (
    // "system" is resolved by the inline script before paint, so the class may differ from the server's.
    <html lang={locale} dir={localeDir(locale)} className={cn(themeClass(theme), locale === "he" && heebo.variable)} suppressHydrationWarning>
      <head>
        {theme === "system" && <script dangerouslySetInnerHTML={{ __html: systemThemeScript }} />}
      </head>
      <body className="min-h-screen antialiased">
        {/* The error page (app/error.tsx) is a client component outside every page's ClientMessages (task 133). */}
        <ClientMessages namespaces={["errorPage"]}>{children}</ClientMessages>
      </body>
    </html>
  );
}
