import { NextIntlClientProvider } from "next-intl";
import { getLocale, getMessages } from "next-intl/server";
import type { ReactNode } from "react";

import { pickNamespaces } from "./pick-namespaces";

/**
 * Gives the client islands inside it the request's language and only the named top-level namespaces of the
 * catalogue (ADR-0011), so `useTranslations` works there without shipping the whole catalogue to the browser.
 */
export async function ClientMessages({ namespaces, children }: { namespaces: string[]; children: ReactNode }) {
  const [locale, messages] = await Promise.all([getLocale(), getMessages()]);
  const picked = pickNamespaces(messages, namespaces);
  return (
    <NextIntlClientProvider locale={locale} messages={picked}>
      {children}
    </NextIntlClientProvider>
  );
}
