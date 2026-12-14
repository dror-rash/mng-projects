import type { Instrumentation } from "next";

// Structured JSON logging (task 137, @repo/log): runs once at start-up, before the zone serves or logs anything.
// Node runtime only: the logger and its request context use node:http and AsyncLocalStorage. The imports stay
// inside `if (process.env.NEXT_RUNTIME === "nodejs")` so the edge build drops them.
export async function register(): Promise<void> {
  if (process.env.NEXT_RUNTIME === "nodejs") {
    const { startLogging } = await import("@repo/log/server");
    startLogging();
  }
}

// The global error handler: an error Next turns into a 500 (render, server action, route handler), logged once with
// its stack for Error Reporting.
export const onRequestError: Instrumentation.onRequestError = async (error, request, context) => {
  if (process.env.NEXT_RUNTIME === "nodejs") {
    const { logRequestError } = await import("@repo/log/server");
    logRequestError(error, request, context);
  }
};
