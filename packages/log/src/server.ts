import { randomUUID } from "node:crypto";
import http from "node:http";
import * as contextModule from "./context";
import type { LogContext } from "./context";
import { createLogger, installProcessHandlers, patchConsole, type LogFields, type Logger } from "./logger";

/**
 * The logger as the Next.js zones use it (task 137, docs/ops/DECISIONS.md D6–D9).
 *
 * Next bundles `instrumentation.ts`, server components, server actions and route handlers separately, and may load
 * this package more than once in one process. The first copy to load puts its logger and its request context
 * (AsyncLocalStorage) on `globalThis`; every later copy uses those, so a role set in a server action reaches the
 * line the error hook writes for the same request.
 */

interface Runtime {
  log: Logger;
  context: typeof contextModule;
  /** Errors already logged, so Next printing the same error with console.error doesn't log it twice. */
  logged: WeakSet<object>;
  /** Per request id: errors Next printed with console.error, logged when the response closes unless the hook did. */
  held: Map<string, Array<() => void>>;
  started: boolean;
}

const KEY = Symbol.for("mng-projects.log.runtime");

function runtime(): Runtime {
  const g = globalThis as { [KEY]?: Runtime };
  g[KEY] ??= { log: createLogger(), context: contextModule, logged: new WeakSet(), held: new Map(), started: false };
  return g[KEY];
}

function once(error: unknown): boolean {
  if (!error || typeof error !== "object") return true;
  const { logged } = runtime();
  if (logged.has(error)) return false;
  logged.add(error);
  return true;
}

function errorLogger(pick: () => Logger, severity: "error" | "critical") {
  return (messageOrError: unknown, fieldsOrError?: unknown, fields?: LogFields): void => {
    const error = messageOrError instanceof Error ? messageOrError : fieldsOrError instanceof Error ? fieldsOrError : undefined;
    if (error && !once(error)) return;
    pick()[severity](messageOrError, fieldsOrError, fields);
  };
}

function delegate(pick: () => Logger): Logger {
  return {
    debug: (m, f) => pick().debug(m, f),
    info: (m, f) => pick().info(m, f),
    notice: (m, f) => pick().notice(m, f),
    warn: (m, f) => pick().warn(m, f),
    error: errorLogger(pick, "error"),
    critical: errorLogger(pick, "critical"),
    child: (fields) => delegate(() => pick().child(fields)),
  };
}

/** The process's logger. Pass the Error itself to `log.error` so Error Reporting gets its stack. */
export const log: Logger = delegate(() => runtime().log);

/**
 * What `console.*` writes to once patched. Next prints a request's error with console.error, sometimes before it
 * calls `onRequestError` (route handlers) and sometimes after. An error printed during a request is held until the
 * response closes: if the error hook logged it by then, with its route and event, Next's copy is dropped; if not, it
 * is logged then, with the request's context. Outside a request it is logged at once.
 */
export const consoleLog: Logger = {
  ...log,
  error: (messageOrError, fieldsOrError, fields) => hold(() => log.error(messageOrError, fieldsOrError, fields), messageOrError, fieldsOrError),
  critical: (messageOrError, fieldsOrError, fields) =>
    hold(() => log.critical(messageOrError, fieldsOrError, fields), messageOrError, fieldsOrError),
};

function hold(write: () => void, ...args: unknown[]): void {
  const { context, held } = runtime();
  const ctx = context.getLogContext();
  const queue = ctx.requestId ? held.get(ctx.requestId) : undefined;
  if (!queue || !args.some((a) => a instanceof Error)) {
    write();
    return;
  }
  const snapshot = { ...ctx };
  queue.push(() => context.runWithLogContext(snapshot, write));
}

/** Replaces the process's logger (tests). */
export function useLogger(logger: Logger): void {
  runtime().log = logger;
}

/** Adds fields to the current request's log context, e.g. the user's role once it is known. Never a user. */
export function setLogContext(fields: Partial<LogContext>): void {
  runtime().context.setLogContext(fields);
}

export function runWithRequestContext<T>(context: LogContext, fn: () => T): T {
  return runtime().context.runWithLogContext(context, fn);
}

/**
 * Runs every request a Node HTTP server in this process handles inside its own log context: the trace Cloud Run
 * attached and an anonymous request id. Next's standalone server has no middleware hook in the Node runtime, so this
 * wraps the server's `request` event. Returns a function that undoes it.
 */
export function wrapRequests(): () => void {
  const proto = http.Server.prototype;
  const original = proto.emit;
  proto.emit = function emit(this: http.Server, event: string | symbol, ...args: unknown[]): boolean {
    if (event !== "request") return Reflect.apply(original, this, [event, ...args]) as boolean;
    const [req, res] = args as [http.IncomingMessage, http.ServerResponse];
    const { context, held } = runtime();
    const requestId = randomUUID();
    held.set(requestId, []);
    res.once("close", () => {
      const queue = held.get(requestId) ?? [];
      held.delete(requestId);
      for (const write of queue) write();
    });
    return context.runWithLogContext({ ...context.traceFromHeaders(req.headers), requestId }, () =>
      Reflect.apply(original, this, [event, ...args]) as boolean,
    );
  } as typeof original;
  return () => {
    proto.emit = original;
  };
}

/**
 * Call once at start-up (instrumentation.ts `register()`, Node runtime): console output becomes structured lines,
 * crashes reach Error Reporting, and every request gets a log context.
 */
export function startLogging(): void {
  const state = runtime();
  if (state.started) return;
  state.started = true;
  patchConsole(consoleLog);
  installProcessHandlers(log);
  wrapRequests();
}

/** The parts of Next's `onRequestError` arguments this reads. Deliberately not the path, query or headers. */
interface RequestErrorRequest {
  method: string;
  path?: string;
  headers?: unknown;
}
interface RequestErrorContext {
  routerKind?: string;
  routePath: string;
  routeType: string;
}

/**
 * The global error handler: Next's `onRequestError` (instrumentation.ts). Logs the error itself (its stack goes to
 * Error Reporting) with the route's pattern, never its URL: invite links carry a token in the path (task 028).
 * Next calls it for errors it turns into a 500, so the status is 500.
 */
export function logRequestError(error: unknown, request: RequestErrorRequest, context: RequestErrorContext): void {
  log.error("request failed", error, {
    event: "http.error",
    route: context.routePath,
    route_type: context.routeType,
    method: request.method,
    status: 500,
  });
}
