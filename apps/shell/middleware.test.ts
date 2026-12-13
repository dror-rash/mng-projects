import { NextRequest } from "next/server";
import { afterEach, describe, expect, it, vi } from "vitest";

import { middleware } from "./middleware";

const MAIN = "https://shell-abc123-zf.a.run.app";

function request(url: string, method = "GET") {
  const host = new URL(url).host;
  return new NextRequest(url, { method, headers: { host } });
}

describe("shell middleware: one public address (task 132)", () => {
  afterEach(() => vi.unstubAllEnvs());

  it("sends the other run.app host to BETTER_AUTH_URL with a 307, keeping path and query", () => {
    vi.stubEnv("BETTER_AUTH_URL", MAIN);
    const response = middleware(request("https://shell-834250103096.me-west1.run.app/signup?next=%2Fdashboard", "POST"));
    expect(response.status).toBe(307);
    expect(response.headers.get("location")).toBe(`${MAIN}/signup?next=%2Fdashboard`);
  });

  it("passes requests on the configured host through", () => {
    vi.stubEnv("BETTER_AUTH_URL", MAIN);
    const response = middleware(request(`${MAIN}/dashboard/projects`));
    expect(response.headers.get("location")).toBeNull();
    expect(response.headers.get("x-middleware-next")).toBe("1");
  });

  it("does nothing locally (http BETTER_AUTH_URL) or on previews (none)", () => {
    vi.stubEnv("BETTER_AUTH_URL", "http://localhost:3000");
    expect(middleware(request("http://127.0.0.1:3000/login")).headers.get("location")).toBeNull();
    vi.stubEnv("BETTER_AUTH_URL", "");
    expect(middleware(request("https://shell-preview-pr-9.a.run.app/login")).headers.get("location")).toBeNull();
  });
});
