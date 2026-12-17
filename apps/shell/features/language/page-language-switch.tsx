import { parseLocale } from "@repo/i18n";
import { LanguageSwitch } from "@repo/ui/language-switch";
import { getLocale, getTranslations } from "next-intl/server";

/**
 * The language switch at the top end of the login and sign-up pages (task 097). Signed out, so nothing is saved:
 * it sets the `locale` cookie and reloads, like the dashboard's.
 */
export async function PageLanguageSwitch() {
  const [locale, t] = await Promise.all([getLocale(), getTranslations("ui.languageSwitch")]);
  return (
    <div className="flex justify-end p-4">
      <LanguageSwitch locale={parseLocale(locale)} label={t("label")} />
    </div>
  );
}
