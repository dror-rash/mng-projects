import { log } from "@repo/log/server";
import type { BetterAuthPlugin } from "better-auth";
import { createAuthMiddleware, isAPIError } from "better-auth/api";

const FLOWS: Record<string, string> = {
  "/sign-up/email": "auth.signup",
  "/sign-in/email": "auth.login",
  "/sign-out": "auth.logout",
};

/** An HTTP status for what the endpoint returned, when it is an error: Better Auth's APIError carries it. */
function failedStatus(returned: unknown): number | undefined {
  if (!isAPIError(returned)) return undefined;
  const { statusCode } = returned as { statusCode?: unknown };
  return typeof statusCode === "number" ? statusCode : undefined;
}

/**
 * Logs `auth.<flow>.failed` with `status` for an auth path (nothing for another path). For refusals in a `before`
 * hook (`authFieldChecks`), which skip the after hooks below. Never who.
 */
export function logAuthFailure(path: string | undefined, status: number) {
  const flow = path === undefined ? undefined : FLOWS[path];
  if (!flow) return;
  log.info("Auth flow failed", { event: `${flow}.failed`, feature: "auth", method: "email", status });
}

/**
 * One business event per sign-up, sign-in and sign-out (task 137, A5): `auth.<flow>.succeeded`, or
 * `auth.<flow>.failed` with the status. Never who: no email, name or user id; the request's trace links the line
 * to the rest of the request.
 */
export function authEvents() {
  return {
    id: "auth-events",
    hooks: {
      after: [
        {
          matcher: (context: { path?: string }) => context.path !== undefined && context.path in FLOWS,
          handler: createAuthMiddleware(async (ctx) => {
            const flow = FLOWS[ctx.path];
            if (!flow) return;
            const status = failedStatus(ctx.context.returned);
            if (status === undefined) {
              log.info("Auth flow succeeded", { event: `${flow}.succeeded`, feature: "auth", method: "email" });
            } else {
              logAuthFailure(ctx.path, status);
            }
          }),
        },
      ],
    },
  } satisfies BetterAuthPlugin;
}
