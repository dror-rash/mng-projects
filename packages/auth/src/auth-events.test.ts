import { createLogger } from "@repo/log";
import { useLogger } from "@repo/log/server";
import { betterAuth } from "better-auth";
import { memoryAdapter } from "better-auth/adapters/memory";
import { beforeEach, describe, expect, it } from "vitest";

import { authEvents } from "./auth-events";
import { testPassword } from "./test-password";

// Business events for sign-up, sign-in and sign-out (task 137, A5): one INFO line per outcome, with an event and
// the feature, never who: no email, name or user id. Through Better Auth's handler, with the in-memory adapter.

const baseURL = "http://localhost:3000";
const password = "correct-horse-battery";
let logged: Record<string, unknown>[];

beforeEach(() => {
  logged = [];
  useLogger(createLogger({ write: (line) => void logged.push(JSON.parse(line)) }));
});

function setUp() {
  const auth = betterAuth({
    database: memoryAdapter({ user: [], session: [], account: [], verification: [] }),
    secret: "a-test-secret-that-is-long-enough-for-better-auth",
    baseURL,
    emailAndPassword: { enabled: true, password: testPassword },
    rateLimit: { enabled: false },
    plugins: [authEvents()],
  });
  const email = `dana-${Math.random().toString(36).slice(2)}@example.com`;

  function post(path: string, body: Record<string, string>, cookie?: string) {
    return auth.handler(
      new Request(`${baseURL}/api/auth${path}`, {
        method: "POST",
        headers: { "content-type": "application/json", origin: baseURL, ...(cookie ? { cookie } : {}) },
        body: JSON.stringify(body),
      }),
    );
  }
  return { email, post };
}

const events = () => logged.map((line) => line.event);

function expectNoOneNamed(email: string) {
  const all = JSON.stringify(logged);
  expect(all).not.toContain(email);
  expect(all).not.toContain("Dana");
  expect(all).not.toMatch(/user_?id/i);
}

describe("auth events", () => {
  it("logs a sign-up, without the email, name or user id", async () => {
    const { email, post } = setUp();

    expect((await post("/sign-up/email", { name: "Dana", email, password })).status).toBe(200);

    expect(logged).toEqual([
      expect.objectContaining({ severity: "INFO", event: "auth.signup.succeeded", feature: "auth", method: "email" }),
    ]);
    expectNoOneNamed(email);
  });

  it("logs a sign-in, and a failed one with its status only", async () => {
    const { email, post } = setUp();
    await post("/sign-up/email", { name: "Dana", email, password });
    logged = [];

    expect((await post("/sign-in/email", { email, password: "wrong-password-1" })).status).toBe(401);
    expect((await post("/sign-in/email", { email, password })).status).toBe(200);

    expect(logged).toEqual([
      expect.objectContaining({ severity: "INFO", event: "auth.login.failed", feature: "auth", method: "email", status: 401 }),
      expect.objectContaining({ severity: "INFO", event: "auth.login.succeeded", feature: "auth", method: "email" }),
    ]);
    expectNoOneNamed(email);
  });

  it("logs a sign-out", async () => {
    const { email, post } = setUp();
    const response = await post("/sign-up/email", { name: "Dana", email, password });
    const cookie = response.headers.getSetCookie().map((c) => c.split(";")[0]).join("; ");
    logged = [];

    expect((await post("/sign-out", {}, cookie)).status).toBe(200);

    expect(events()).toEqual(["auth.logout.succeeded"]);
    expectNoOneNamed(email);
  });

  it("logs a failed sign-up with its status only", async () => {
    const { post } = setUp();

    expect((await post("/sign-up/email", { name: "Dana", email: "not-an-email", password })).status).toBe(400);

    expect(events()).toEqual(["auth.signup.failed"]);
    expect(logged[0]).toMatchObject({ status: 400 });
  });
});
