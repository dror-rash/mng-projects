import { getPoolDb, schema } from "@repo/db";
import type { BetterAuthOptions } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";

import { authEvents } from "./auth-events";
import { MAX_PASSWORD_LENGTH, MIN_PASSWORD_LENGTH } from "./error-codes";
import { authFieldChecks } from "./field-checks";
import { addressOptions, rateLimitOptions } from "./rate-limit";
import { signInLanguage } from "./sign-in-language";
import { signInLockout } from "./sign-in-lockout";

type Env = Record<string, string | undefined>;

/**
 * Better Auth's options for every zone, from `env`. Separate from `server.ts` (which adds the Next.js
 * plugin) so database tests can build several instances with the same settings.
 */
export function authOptions(env: Env) {
  // Preview deploys have unpredictable *.run.app hosts; only they set ALLOW_PREVIEW_ORIGINS.
  const allowPreviewOrigins = env.ALLOW_PREVIEW_ORIGINS === "true";

  return {
    // The pool, never a request's `withAccess` transaction: the adapter keeps what it is given, and
    // getAuth() may first run inside one. Auth tables have grants and no row-level security.
    database: drizzleAdapter(getPoolDb(), { provider: "pg", schema }),
    secret: env.BETTER_AUTH_SECRET,
    baseURL: env.BETTER_AUTH_URL,
    trustedOrigins: allowPreviewOrigins ? ["https://*.run.app", "https://*.a.run.app"] : [],
    emailAndPassword: { enabled: true, minPasswordLength: MIN_PASSWORD_LENGTH, maxPasswordLength: MAX_PASSWORD_LENGTH },
    ...rateLimitOptions(env),
    advanced: {
      // Must be identical in every zone, or one zone can't read another's cookie.
      useSecureCookies: env.NODE_ENV === "production",
      ...addressOptions(),
    },
    // Failed sign-ins per email (task 090); on whatever AUTH_DISABLE_RATE_LIMIT says. Then the field checks (task
    // 097): after the lockout, so every attempt is still counted and a locked email always gets the lockout. The
    // language cookie at sign-in (task 095). A log event per sign-up, sign-in and sign-out (task 137). server.ts
    // adds nextCookies last. The order matters: before hooks run in this order (field-checks.test.ts).
    plugins: [signInLockout(), authFieldChecks(), signInLanguage(), authEvents()],
  } satisfies BetterAuthOptions;
}
