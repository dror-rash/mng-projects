import { getLogContext } from "./context";
import { redact, redactString, type RedactOptions } from "./redact";

/**
 * Structured logger for Cloud Run.
 *
 * Writes one JSON object per line to stdout. Cloud Logging turns each line into
 * a LogEntry with `jsonPayload`, sets the severity from `severity`, links the
 * line to its request trace, and Error Reporting groups errors because they are
 * written in its ReportedErrorEvent format. No dependencies, no network.
 */

export type Severity = "DEBUG" | "INFO" | "NOTICE" | "WARNING" | "ERROR" | "CRITICAL" | "ALERT" | "EMERGENCY";

const RANK: Record<Severity, number> = {
  DEBUG: 100, INFO: 200, NOTICE: 300, WARNING: 400, ERROR: 500, CRITICAL: 600, ALERT: 700, EMERGENCY: 800,
};

const REPORTED_ERROR_TYPE = "type.googleapis.com/google.devtools.clouderrorreporting.v1beta1.ReportedErrorEvent";

/** Fields every line may carry. Keep values free of personal data; they are redacted anyway. */
export interface LogFields {
  /** Dotted business event name: "task.status.changed", "report.exported". */
  event?: string;
  feature?: string;
  [key: string]: unknown;
}

export interface LoggerOptions {
  /** Service name; defaults to Cloud Run's K_SERVICE. */
  service?: string;
  /** Release; defaults to RELEASE (set it to the git SHA at deploy), then Cloud Run's K_REVISION. */
  version?: string;
  /** GCP project id, needed to link lines to traces. Defaults to GOOGLE_CLOUD_PROJECT. */
  projectId?: string;
  /** "staging" | "production". Defaults to APP_ENV. */
  environment?: string;
  /** Lines below this are dropped. Defaults to LOG_LEVEL or INFO. */
  minSeverity?: Severity;
  redact?: RedactOptions;
  /** Where lines go. Defaults to process.stdout. Replace in tests. */
  write?: (line: string) => void;
}

export interface Logger {
  debug(message: string, fields?: LogFields): void;
  info(message: string, fields?: LogFields): void;
  notice(message: string, fields?: LogFields): void;
  warn(message: string, fields?: LogFields): void;
  /** Pass the Error itself so Error Reporting gets the stack trace. */
  error(messageOrError: string | unknown, fieldsOrError?: LogFields | unknown, fields?: LogFields): void;
  critical(messageOrError: string | unknown, fieldsOrError?: LogFields | unknown, fields?: LogFields): void;
  child(fields: LogFields): Logger;
}

function toError(value: unknown): Error | undefined {
  if (value instanceof Error) return value;
  if (value && typeof value === "object" && "stack" in value && "message" in value) {
    const e = new Error(String((value as { message: unknown }).message));
    e.stack = String((value as { stack: unknown }).stack);
    return e;
  }
  return undefined;
}

export function createLogger(options: LoggerOptions = {}, baseFields: LogFields = {}): Logger {
  const env = process.env;
  const service = options.service ?? env.K_SERVICE ?? "mng-projects";
  const version = options.version ?? env.RELEASE ?? env.K_REVISION ?? "unknown";
  const projectId = options.projectId ?? env.GOOGLE_CLOUD_PROJECT;
  const environment = options.environment ?? env.APP_ENV;
  const minSeverity = options.minSeverity ?? ((env.LOG_LEVEL?.toUpperCase() as Severity) in RANK ? (env.LOG_LEVEL!.toUpperCase() as Severity) : "INFO");
  const write = options.write ?? ((line: string) => process.stdout.write(`${line}\n`));
  const redactOptions = options.redact ?? {};

  const emit = (severity: Severity, message: string, fields: LogFields, error?: Error): void => {
    if (RANK[severity] < RANK[minSeverity]) return;
    const ctx = getLogContext();
    const entry: Record<string, unknown> = {
      severity,
      message: redactString(message, redactOptions),
      ...(redact({ ...baseFields, ...fields }, redactOptions) as Record<string, unknown>),
      release: version,
      ...(environment ? { environment } : {}),
      ...(ctx.userRole ? { user_role: ctx.userRole } : {}),
      ...(ctx.feature && !fields.feature ? { feature: ctx.feature } : {}),
      ...(ctx.requestId ? { request_id: ctx.requestId } : {}),
      ...(ctx.customerId ? { customer_id: ctx.customerId } : {}),
    };

    if (ctx.traceId && projectId) {
      entry["logging.googleapis.com/trace"] = `projects/${projectId}/traces/${ctx.traceId}`;
      if (ctx.spanId) entry["logging.googleapis.com/spanId"] = ctx.spanId;
      if (ctx.sampled !== undefined) entry["logging.googleapis.com/trace_sampled"] = ctx.sampled;
    }

    if (error) {
      // Error Reporting reads the stack trace from `message` in this format.
      const stack = error.stack ?? `${error.name}: ${error.message}`;
      entry["@type"] = REPORTED_ERROR_TYPE;
      entry.message = redactString(message && message !== error.message ? `${message}\n${stack}` : stack, {
        ...redactOptions,
        maxStringLength: Math.max(redactOptions.maxStringLength ?? 0, 16000),
      });
      entry.serviceContext = { service, version };
      entry.error_name = error.name;
    }

    let line: string;
    try {
      line = JSON.stringify(entry);
    } catch {
      line = JSON.stringify({ severity, message: "[unserializable log entry]", release: version });
    }
    write(line);
  };

  const errorLike = (severity: Severity) =>
    (messageOrError: string | unknown, fieldsOrError?: LogFields | unknown, fields: LogFields = {}): void => {
      if (typeof messageOrError === "string") {
        const err = toError(fieldsOrError);
        const extra = err ? fields : ((fieldsOrError as LogFields | undefined) ?? {});
        emit(severity, messageOrError, extra, err);
      } else {
        const err = toError(messageOrError) ?? new Error(String(messageOrError));
        emit(severity, err.message, (fieldsOrError as LogFields | undefined) ?? {}, err);
      }
    };

  return {
    debug: (m, f = {}) => emit("DEBUG", m, f),
    info: (m, f = {}) => emit("INFO", m, f),
    notice: (m, f = {}) => emit("NOTICE", m, f),
    warn: (m, f = {}) => emit("WARNING", m, f),
    error: errorLike("ERROR"),
    critical: errorLike("CRITICAL"),
    child: (fields) => createLogger({ ...options, write }, { ...baseFields, ...fields }),
  };
}

/**
 * Routes existing console.* calls through the logger, so free-text logs become
 * structured lines on day one, before every call site is migrated.
 */
export function patchConsole(logger: Logger): () => void {
  const original = { log: console.log, info: console.info, warn: console.warn, error: console.error, debug: console.debug };
  const format = (args: unknown[]): { message: string; error?: Error; extra?: Record<string, unknown> } => {
    const error = args.map(toError).find(Boolean);
    const parts = args.filter((a) => !(a instanceof Error)).map((a) => {
      if (typeof a === "string") return a;
      try { return JSON.stringify(a); } catch { return String(a); }
    });
    return { message: parts.join(" ") || error?.message || "", error };
  };
  console.log = (...a: unknown[]) => logger.info(format(a).message);
  console.info = (...a: unknown[]) => logger.info(format(a).message);
  console.debug = (...a: unknown[]) => logger.debug(format(a).message);
  console.warn = (...a: unknown[]) => {
    const f = format(a);
    logger.warn(f.message, f.error ? { error_name: f.error.name } : {});
  };
  console.error = (...a: unknown[]) => {
    const f = format(a);
    if (f.error) logger.error(f.message, f.error);
    else logger.error(f.message);
  };
  return () => Object.assign(console, original);
}

/** Logs crashes in Error Reporting's format before the process exits. */
export function installProcessHandlers(logger: Logger): void {
  process.on("uncaughtException", (err) => {
    logger.critical("uncaughtException", err);
    process.exitCode = 1;
  });
  process.on("unhandledRejection", (reason) => {
    logger.error("unhandledRejection", toError(reason) ?? new Error(String(reason)));
  });
}
