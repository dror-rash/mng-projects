import { NextIntlClientProvider } from "next-intl";
import { getLocale, getMessages } from "next-intl/server";
import type { ReactNode } from "react";

/**
 * Gives the client islands inside it the request's language and only the named top-level namespaces of the
 * catalogue (ADR-0011), so `useTranslations` works there without shipping the whole catalogue to the browser.
 * The same API as the dashboard's (zones never import each other).
 */
export async function ClientMessages({ namespaces, children }: { namespaces: string[]; children: ReactNode }) {
  const [locale, messages] = await Promise.all([getLocale(), getMessages()]);
  const picked = Object.fromEntries(namespaces.filter((n) => n in messages).map((n) => [n, messages[n]]));
  return (
    <NextIntlClientProvider locale={locale} messages={picked}>
      {children}
    </NextIntlClientProvider>
  );
}
