import assert from "node:assert/strict";
import { test } from "vitest";
import { createLogger, patchConsole, redact, redactString, runWithLogContext, setLogContext, traceFromHeaders } from "./index";

function capture() {
  const lines: Record<string, unknown>[] = [];
  const logger = createLogger({ service: "mng-projects", version: "abc123", projectId: "proj", environment: "staging", write: (l) => lines.push(JSON.parse(l)) });
  return { lines, logger };
}

test("info writes one Cloud Logging JSON line", () => {
  const { lines, logger } = capture();
  logger.info("task moved", { event: "task.status.changed", feature: "tasks", from: "open", to: "done" });
  assert.equal(lines.length, 1);
  assert.deepEqual(lines[0], {
    severity: "INFO", message: "task moved", event: "task.status.changed", feature: "tasks",
    from: "open", to: "done", release: "abc123", environment: "staging",
  });
});

test("errors use Error Reporting's format with the stack in message", () => {
  const { lines, logger } = capture();
  const err = new TypeError("cannot read x");
  logger.error("export failed", err, { event: "report.export.failed" });
  const e = lines[0];
  assert.equal(e.severity, "ERROR");
  assert.equal(e["@type"], "type.googleapis.com/google.devtools.clouderrorreporting.v1beta1.ReportedErrorEvent");
  assert.match(String(e.message), /^export failed\nTypeError: cannot read x\n\s+at /);
  assert.deepEqual(e.serviceContext, { service: "mng-projects", version: "abc123" });
  assert.equal(e.event, "report.export.failed");
});

test("error(err) without a message works", () => {
  const { lines, logger } = capture();
  logger.error(new Error("boom"));
  assert.match(String(lines[0].message), /^Error: boom/);
});

test("personal data and secrets are removed from messages, fields and stacks", () => {
  const { lines, logger } = capture();
  logger.error(
    "failed for dana@example.com phone 054-1234567",
    new Error("user dana@example.com id 123456789 token Bearer abcdefghijklmnop"),
    { email: "x@y.com", user: { name: "Dana", password: "p", role: "admin" }, note: "call +972 52 123 4567" },
  );
  const s = JSON.stringify(lines[0]);
  for (const leaked of ["dana@example.com", "054-1234567", "123456789", "abcdefghijklmnop", "x@y.com", "\"p\"", "52 123 4567"]) {
    assert.ok(!s.includes(leaked), `leaked ${leaked}: ${s}`);
  }
  assert.equal((lines[0].user as Record<string, unknown>).role, "admin");
});

test("request context adds trace and role", () => {
  const { lines, logger } = capture();
  const trace = traceFromHeaders({ "x-cloud-trace-context": "105445aa7843bc8bf206b12000100000/1;o=1" });
  runWithLogContext({ ...trace, requestId: "r1" }, () => {
    setLogContext({ userRole: "manager" });
    logger.info("hello");
  });
  assert.equal(lines[0]["logging.googleapis.com/trace"], "projects/proj/traces/105445aa7843bc8bf206b12000100000");
  assert.equal(lines[0]["logging.googleapis.com/spanId"], "0000000000000001");
  assert.equal(lines[0]["logging.googleapis.com/trace_sampled"], true);
  assert.equal(lines[0].user_role, "manager");
});

test("traceparent header is parsed", () => {
  const t = traceFromHeaders({ traceparent: "00-4bf92f3577b34da6a3ce929d0e0e4736-00f067aa0ba902b7-01" });
  assert.deepEqual(t, { traceId: "4bf92f3577b34da6a3ce929d0e0e4736", spanId: "00f067aa0ba902b7", sampled: true });
});

test("minSeverity drops lower lines", () => {
  const lines: string[] = [];
  const logger = createLogger({ minSeverity: "WARNING", write: (l) => lines.push(l) });
  logger.info("no");
  logger.warn("yes");
  assert.equal(lines.length, 1);
});

test("patchConsole turns console output into structured lines", () => {
  const { lines, logger } = capture();
  const restore = patchConsole(logger);
  try {
    console.log("plain text", { a: 1 });
    console.error("db failed", new Error("ECONNRESET"));
  } finally {
    restore();
  }
  assert.equal(lines[0].severity, "INFO");
  assert.equal(lines[0].message, 'plain text {"a":1}');
  assert.equal(lines[1].severity, "ERROR");
  assert.match(String(lines[1].message), /db failed\nError: ECONNRESET/);
});

test("circular and deep objects do not throw", () => {
  const a: Record<string, unknown> = { x: 1 };
  a.self = a;
  assert.deepEqual(redact(a), { x: 1, self: "[Circular]" });
  assert.equal(redactString("x".repeat(10), { maxStringLength: 4 }), "xxxx…[truncated 6 chars]");
});
