import { parseLocale } from "@repo/i18n";
import { NextIntlClientProvider } from "next-intl";
import type { ReactNode } from "react";

import en from "../../messages/en.json";
import he from "../../messages/he.json";

/**
 * The whole dashboard catalogue in one language, for component tests and Storybook (the toolbar's language), where
 * no request picks it. Pages use `ClientMessages` instead.
 */
export function MessagesProvider({ locale, children }: { locale?: string; children: ReactNode }) {
  const language = parseLocale(locale);
  return (
    <NextIntlClientProvider locale={language} messages={language === "he" ? he : en}>
      {children}
    </NextIntlClientProvider>
  );
}
