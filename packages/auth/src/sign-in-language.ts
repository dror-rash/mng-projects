import { savedLocale as savedInDatabase, withAccess } from "@repo/db";
import { LOCALE_COOKIE, LOCALE_COOKIE_OPTIONS, localeAtSignIn, parseLocale } from "@repo/i18n";
import type { BetterAuthPlugin } from "better-auth";
import { createAuthMiddleware, isAPIError } from "better-auth/api";

const SIGN_IN_PATH = "/sign-in/email";

/** What failed, for the log: the error's class and code, never its message (it can quote query values). */
function errorName(error: unknown) {
  const { name, code } = (error ?? {}) as { name?: unknown; code?: unknown };
  return [name, code].filter((part) => typeof part === "string").join(" ") || "unknown error";
}

/** The language `userId` saved, or null: from `user_preference` as that user (row-level security, task 095). */
async function readSaved(userId: string) {
  return withAccess(userId, () => savedInDatabase(userId));
}

/**
 * The language at sign-in (task 095, ADR-0011): after a successful /sign-in/email, the `locale` cookie is
 * always overwritten, in the same response, with the person's saved choice, otherwise their browser's language
 * (Accept-Language), never the cookie a previous person left on a shared computer. Either value goes through
 * `parseLocale`. Sign-up and sign-out leave the cookie as it is; nothing is saved here.
 */
export function signInLanguage(options: { savedLocale?: (userId: string) => Promise<string | null> } = {}) {
  const savedLocale = options.savedLocale ?? readSaved;

  return {
    id: "sign-in-language",
    hooks: {
      after: [
        {
          matcher: (context: { path?: string }) => context.path === SIGN_IN_PATH,
          handler: createAuthMiddleware(async (ctx) => {
            const userId = ctx.context.newSession?.user.id;
            if (!userId || isAPIError(ctx.context.returned)) return;
            // Without the saved choice (the database failed) the browser's language still replaces the old cookie.
            // The warning names no one: no user id or email, only what failed.
            const saved = await savedLocale(userId).catch((error: unknown) => {
              console.warn("sign-in language: couldn't read the saved language; using the browser's", errorName(error));
              return null;
            });
            const locale = parseLocale(localeAtSignIn(saved, ctx.headers?.get("accept-language")));
            ctx.setCookie(LOCALE_COOKIE, locale, LOCALE_COOKIE_OPTIONS);
          }),
        },
      ],
    },
  } satisfies BetterAuthPlugin;
}
