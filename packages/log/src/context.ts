import { AsyncLocalStorage } from "node:async_hooks";

/** Per-request fields added to every log line written while the request runs. */
export interface LogContext {
  traceId?: string;
  spanId?: string;
  sampled?: boolean;
  /** A role, never a name or an email: "admin", "manager", "member". */
  userRole?: string;
  feature?: string;
  /** Anonymous request id, useful when tracing is off. */
  requestId?: string;
  /** Customer id, for when there is more than one customer. */
  customerId?: string;
}

const storage = new AsyncLocalStorage<LogContext>();

export function runWithLogContext<T>(context: LogContext, fn: () => T): T {
  const parent = storage.getStore() ?? {};
  return storage.run({ ...parent, ...context }, fn);
}

export function getLogContext(): LogContext {
  return storage.getStore() ?? {};
}

/** Adds fields to the current request's context (for example once the user's role is known). */
export function setLogContext(fields: Partial<LogContext>): void {
  const store = storage.getStore();
  if (store) Object.assign(store, fields);
}

type HeaderBag = Record<string, string | string[] | undefined> | { get(name: string): string | null };

function header(headers: HeaderBag, name: string): string | undefined {
  if (typeof (headers as { get?: unknown }).get === "function") {
    return (headers as { get(name: string): string | null }).get(name) ?? undefined;
  }
  const raw = (headers as Record<string, string | string[] | undefined>)[name.toLowerCase()];
  return Array.isArray(raw) ? raw[0] : raw;
}

/**
 * Reads the trace that Cloud Run attaches to each request, from `traceparent`
 * (W3C) or `X-Cloud-Trace-Context` ("TRACE_ID/SPAN_ID;o=1").
 */
export function traceFromHeaders(headers: HeaderBag): Pick<LogContext, "traceId" | "spanId" | "sampled"> {
  const traceparent = header(headers, "traceparent");
  if (traceparent) {
    const m = /^[\da-f]{2}-([\da-f]{32})-([\da-f]{16})-([\da-f]{2})$/i.exec(traceparent.trim());
    if (m) return { traceId: m[1], spanId: m[2], sampled: (Number.parseInt(m[3] ?? "00", 16) & 1) === 1 };
  }
  const cloud = header(headers, "x-cloud-trace-context");
  if (cloud) {
    const m = /^([\da-f]{32})(?:\/(\d+))?(?:;o=(\d))?/i.exec(cloud.trim());
    if (m) {
      const spanId = m[2] ? BigInt(m[2]).toString(16).padStart(16, "0") : undefined;
      return { traceId: m[1], spanId, sampled: m[3] === "1" };
    }
  }
  return {};
}
