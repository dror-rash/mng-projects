import { describe, expect, it } from "vitest";

import { canonicalRedirect } from "./canonical-host";

const MAIN = "https://shell-abc123-zf.a.run.app";
const OTHER = "shell-834250103096.me-west1.run.app";

describe("canonicalRedirect (task 132)", () => {
  it("sends a request on another host to the configured origin, keeping path and query", () => {
    expect(canonicalRedirect({ configured: MAIN, host: OTHER, path: "/signup?next=%2Fdashboard" })).toBe(
      `${MAIN}/signup?next=%2Fdashboard`,
    );
  });

  it("leaves a request on the configured host alone", () => {
    expect(canonicalRedirect({ configured: MAIN, host: "shell-abc123-zf.a.run.app", path: "/login" })).toBeNull();
  });

  it("compares hosts without case", () => {
    expect(canonicalRedirect({ configured: MAIN, host: "SHELL-ABC123-ZF.A.RUN.APP", path: "/" })).toBeNull();
  });

  it("treats a different port as a different host", () => {
    expect(canonicalRedirect({ configured: "https://app.example:8443", host: "app.example", path: "/" })).toBe(
      "https://app.example:8443/",
    );
    expect(canonicalRedirect({ configured: "https://app.example:8443", host: "app.example:8443", path: "/" })).toBeNull();
  });

  it("does nothing without an https configured origin (local, CI and previews)", () => {
    expect(canonicalRedirect({ configured: undefined, host: OTHER, path: "/" })).toBeNull();
    expect(canonicalRedirect({ configured: "", host: OTHER, path: "/" })).toBeNull();
    expect(canonicalRedirect({ configured: "http://localhost:3000", host: "127.0.0.1:3000", path: "/" })).toBeNull();
    expect(canonicalRedirect({ configured: "not a url", host: OTHER, path: "/" })).toBeNull();
  });

  it("does nothing without a host header", () => {
    expect(canonicalRedirect({ configured: MAIN, host: null, path: "/" })).toBeNull();
    expect(canonicalRedirect({ configured: MAIN, host: "", path: "/" })).toBeNull();
  });

  it("never leaves the configured origin, whatever the path", () => {
    for (const path of ["//evil.example/x", "/\\evil.example", "/%2F%2Fevil.example", "/a?b=//evil.example", "x"]) {
      const target = canonicalRedirect({ configured: MAIN, host: OTHER, path });
      expect(target).not.toBeNull();
      expect(new URL(target as string).origin).toBe(MAIN);
    }
  });

  it("drops a path on the configured URL itself and uses its origin only", () => {
    expect(canonicalRedirect({ configured: `${MAIN}/base`, host: OTHER, path: "/login" })).toBe(`${MAIN}/login`);
  });
});
