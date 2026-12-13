"use server";

import { getSession } from "@repo/auth/server";
import { saveLocale, withAccess } from "@repo/db";
import { LOCALE_COOKIE, LOCALE_COOKIE_OPTIONS, parseLocale } from "@repo/i18n";
import { cookies } from "next/headers";

/**
 * The language switch's choice (task 095). Signed in, it is saved for me (my row in `user_preference`, inside
 * `withAccess`), so every sign-in gets it; either way it becomes this browser's `locale` cookie. Anything but a
 * language we have becomes English. The switch reloads the page afterwards.
 */
export async function chooseLanguageAction(choice: string) {
  const locale = parseLocale(choice);
  const session = await getSession();
  if (session) {
    await withAccess(session.user.id, () => saveLocale(session.user.id, locale));
  }
  (await cookies()).set(LOCALE_COOKIE, locale, LOCALE_COOKIE_OPTIONS);
}
