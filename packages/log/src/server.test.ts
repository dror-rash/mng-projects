import http from "node:http";
import type { AddressInfo } from "node:net";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createLogger } from "./logger";
import * as server from "./server";
import { consoleLog, log, logRequestError, setLogContext, useLogger, wrapRequests } from "./server";

let lines: Record<string, unknown>[] = [];

beforeEach(() => {
  lines = [];
  useLogger(
    createLogger({ service: "dashboard", version: "abc1234", projectId: "proj", environment: "staging", write: (l) => lines.push(JSON.parse(l)) }),
  );
});

async function request(server: http.Server, headers: Record<string, string>): Promise<void> {
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  const { port } = server.address() as AddressInfo;
  try {
    await fetch(`http://127.0.0.1:${port}/`, { headers });
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
}

describe("wrapRequests", () => {
  let restore: (() => void) | undefined;
  afterEach(() => restore?.());

  it("runs every request in a context with its trace, a request id and the role set later", async () => {
    restore = wrapRequests();
    const server = http.createServer((_req, res) => {
      setTimeout(() => {
        setLogContext({ userRole: "worker" });
        log.info("handled");
        res.end("ok");
      }, 1);
    });
    await request(server, { "x-cloud-trace-context": "105445aa7843bc8bf206b12000100000/1;o=1" });

    expect(lines).toHaveLength(1);
    expect(lines[0]).toMatchObject({
      message: "handled",
      user_role: "worker",
      "logging.googleapis.com/trace": "projects/proj/traces/105445aa7843bc8bf206b12000100000",
    });
    expect(lines[0]?.request_id).toMatch(/^[0-9a-f-]{36}$/);
  });

  it("gives two requests their own context", async () => {
    restore = wrapRequests();
    const server = http.createServer((req, res) => {
      if (req.headers["x-role"]) setLogContext({ userRole: String(req.headers["x-role"]) });
      log.info("handled");
      res.end();
    });
    await request(server, { "x-role": "admin" });
    await request(server, {});

    expect(lines[0]?.user_role).toBe("admin");
    expect(lines[1]?.user_role).toBeUndefined();
    expect(lines[0]?.request_id).not.toBe(lines[1]?.request_id);
  });

  it("is undone by its restore function", async () => {
    wrapRequests()();
    const server = http.createServer((_req, res) => {
      setLogContext({ userRole: "admin" });
      log.info("handled");
      res.end();
    });
    await request(server, {});
    expect(lines[0]?.request_id).toBeUndefined();
  });
});

describe("errors Next prints with console.error during a request", () => {
  let restore: (() => void) | undefined;
  afterEach(() => restore?.());
  const routeContext = { routerKind: "App Router", routePath: "/api/x", routeType: "route" };

  it("keep the error hook's line, with its route, when Next prints the error first", async () => {
    restore = wrapRequests();
    const server = http.createServer((req, res) => {
      const err = new TypeError("boom");
      consoleLog.error(" ⨯", err); // Next prints it…
      logRequestError(err, { method: req.method ?? "GET" }, routeContext); // …then calls onRequestError
      res.statusCode = 500;
      res.end();
    });
    await request(server, {});

    expect(lines).toHaveLength(1);
    expect(lines[0]).toMatchObject({ event: "http.error", route: "/api/x", error_name: "TypeError" });
    expect(lines[0]?.request_id).toBeDefined();
  });

  it("are still logged, with the request's context, when the error hook doesn't see them", async () => {
    restore = wrapRequests();
    const server = http.createServer((_req, res) => {
      setLogContext({ userRole: "admin" });
      consoleLog.error(" ⨯", new Error("only printed"));
      res.end();
    });
    await request(server, { "x-cloud-trace-context": "105445aa7843bc8bf206b12000100000/1;o=1" });

    expect(lines).toHaveLength(1);
    expect(lines[0]).toMatchObject({ severity: "ERROR", error_name: "Error", user_role: "admin" });
    expect(lines[0]?.["logging.googleapis.com/trace"]).toBe("projects/proj/traces/105445aa7843bc8bf206b12000100000");
  });

  it("are logged at once outside a request", () => {
    consoleLog.error("startup failed", new Error("boom"));
    expect(lines).toHaveLength(1);
  });
});

describe("logRequestError", () => {
  it("logs the error with its stack, the route pattern and method, and no URL, query or headers", () => {
    const err = Object.assign(new TypeError("cannot read x"), { digest: "123" });
    logRequestError(
      err,
      { path: "/dashboard/invite/secret-token?email=dana@example.com", method: "POST", headers: { cookie: "session=abc" } },
      { routerKind: "App Router", routePath: "/invite/[token]", routeType: "route" },
    );

    expect(lines).toHaveLength(1);
    const entry = lines[0] ?? {};
    expect(entry).toMatchObject({
      severity: "ERROR",
      event: "http.error",
      route: "/invite/[token]",
      route_type: "route",
      method: "POST",
      status: 500,
      error_name: "TypeError",
    });
    expect(String(entry.message)).toMatch(/^request failed\nTypeError: cannot read x\n\s+at /);
    const text = JSON.stringify(entry);
    for (const leaked of ["secret-token", "dana@example.com", "session=abc"]) expect(text).not.toContain(leaked);
  });

  it("logs an error once even when Next also prints it with console.error", () => {
    const err = new Error("boom");
    logRequestError(err, { path: "/", method: "GET", headers: {} }, { routerKind: "App Router", routePath: "/", routeType: "render" });
    log.error("⨯", err);
    logRequestError(err, { path: "/", method: "GET", headers: {} }, { routerKind: "App Router", routePath: "/", routeType: "render" });

    expect(lines).toHaveLength(1);
  });
});

describe("one logger per process", () => {
  it("is shared through globalThis, so separately bundled copies use the same logger and context", async () => {
    vi.resetModules();
    const other = await import("./server");
    expect(other).not.toBe(server);
    other.runWithRequestContext({ requestId: "r1" }, () => {
      setLogContext({ userRole: "auditor" });
      other.log.info("from another copy");
    });
    expect(lines).toEqual([expect.objectContaining({ message: "from another copy", request_id: "r1", user_role: "auditor" })]);
  });
});
