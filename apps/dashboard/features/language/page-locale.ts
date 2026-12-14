import { type Locale, parseLocale } from "@repo/i18n";
import { getLocale } from "next-intl/server";

/** The request's language for a Server Component (the one i18n/request.ts picked), parsed to "en" or "he". */
export async function pageLocale(): Promise<Locale> {
  return parseLocale(await getLocale());
}
