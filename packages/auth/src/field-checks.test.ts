import { betterAuth } from "better-auth";
import { memoryAdapter } from "better-auth/adapters/memory";
import { describe, expect, it } from "vitest";

import { MAX_PASSWORD_LENGTH, MIN_PASSWORD_LENGTH } from "./error-codes";
import { authFieldChecks, fieldErrors } from "./field-checks";
import { countAttempt, isLocked, type LockoutState, type LockoutStore, signInLockout } from "./sign-in-lockout";

// The sign-in and sign-up field checks (task 097): one code per bad field, all at once, from the body alone.

const SIGN_UP = "/sign-up/email";
const SIGN_IN = "/sign-in/email";
const good = { name: "Someone", email: "someone@example.com", password: "correct-horse" };

describe("the sign-up field checks", () => {
  it("passes a good sign-up", () => {
    expect(fieldErrors(SIGN_UP, good)).toEqual({});
  });

  it("refuses an empty name, or one of spaces only", () => {
    expect(fieldErrors(SIGN_UP, { ...good, name: "" })).toEqual({ name: "NAME_REQUIRED" });
    expect(fieldErrors(SIGN_UP, { ...good, name: "   " })).toEqual({ name: "NAME_REQUIRED" });
  });

  it("refuses an empty or invalid email", () => {
    for (const email of ["", "   ", "not-an-email", "a@b", "@example.com", "a@.com", "a b@example.com"]) {
      expect(fieldErrors(SIGN_UP, { ...good, email }), email).toEqual({ email: "INVALID_EMAIL" });
    }
  });

  it("accepts the usual email shapes", () => {
    for (const email of ["a@b.co", "first.last+tag@sub.example.org", " someone@example.com "]) {
      expect(fieldErrors(SIGN_UP, { ...good, email }), email).toEqual({});
    }
  });

  it("refuses a password shorter than the minimum, an empty one included", () => {
    expect(fieldErrors(SIGN_UP, { ...good, password: "x".repeat(MIN_PASSWORD_LENGTH - 1) })).toEqual({
      password: "PASSWORD_TOO_SHORT",
    });
    expect(fieldErrors(SIGN_UP, { ...good, password: "" })).toEqual({ password: "PASSWORD_TOO_SHORT" });
    expect(fieldErrors(SIGN_UP, { ...good, password: "x".repeat(MIN_PASSWORD_LENGTH) })).toEqual({});
  });

  it("refuses a password longer than the maximum", () => {
    expect(fieldErrors(SIGN_UP, { ...good, password: "x".repeat(MAX_PASSWORD_LENGTH) })).toEqual({});
    expect(fieldErrors(SIGN_UP, { ...good, password: "x".repeat(MAX_PASSWORD_LENGTH + 1) })).toEqual({
      password: "PASSWORD_TOO_LONG",
    });
  });

  it("names every bad field at once", () => {
    expect(fieldErrors(SIGN_UP, { name: "", email: "nope", password: "short" })).toEqual({
      name: "NAME_REQUIRED",
      email: "INVALID_EMAIL",
      password: "PASSWORD_TOO_SHORT",
    });
  });

  it("counts missing or non-string fields as empty", () => {
    expect(fieldErrors(SIGN_UP, {})).toEqual({
      name: "NAME_REQUIRED",
      email: "INVALID_EMAIL",
      password: "PASSWORD_TOO_SHORT",
    });
    expect(fieldErrors(SIGN_UP, { name: 1, email: ["a@b.co"], password: 12345678 })).toEqual({
      name: "NAME_REQUIRED",
      email: "INVALID_EMAIL",
      password: "PASSWORD_TOO_SHORT",
    });
    expect(fieldErrors(SIGN_UP, undefined)).toEqual({
      name: "NAME_REQUIRED",
      email: "INVALID_EMAIL",
      password: "PASSWORD_TOO_SHORT",
    });
  });
});

describe("the sign-in field checks", () => {
  it("passes a good sign-in, without a name", () => {
    expect(fieldErrors(SIGN_IN, { email: good.email, password: good.password })).toEqual({});
  });

  it("refuses an empty or invalid email", () => {
    expect(fieldErrors(SIGN_IN, { email: "not-an-email", password: "x" })).toEqual({ email: "INVALID_EMAIL" });
    expect(fieldErrors(SIGN_IN, { email: "", password: "x" })).toEqual({ email: "INVALID_EMAIL" });
  });

  it("refuses only an empty password: no length rule at sign-in", () => {
    expect(fieldErrors(SIGN_IN, { email: good.email, password: "" })).toEqual({ password: "PASSWORD_REQUIRED" });
    expect(fieldErrors(SIGN_IN, { email: good.email, password: "x" })).toEqual({});
  });
});

describe("other paths", () => {
  it("are left alone", () => {
    expect(fieldErrors("/sign-out", {})).toEqual({});
  });
});

// Through Better Auth with the lockout before the field checks, as in `authOptions` (memory adapter and store).
describe("sign-in and sign-up with the field checks", () => {
  const baseURL = "http://localhost:3000";
  const password = "correct-horse-battery";
  const start = new Date("2026-12-17T12:00:00.000Z");

  function memoryStore() {
    const rows = new Map<string, LockoutState>();
    const store: LockoutStore = {
      async attempt(key, now) {
        const row = rows.get(key);
        if (isLocked(row, now)) return "locked";
        rows.set(key, countAttempt(row, now));
        return "allowed";
      },
      async reset(key) {
        rows.delete(key);
      },
    };
    return { store, rows };
  }

  async function setUp() {
    const { store, rows } = memoryStore();
    const auth = betterAuth({
      database: memoryAdapter({ user: [], session: [], account: [], verification: [] }),
      secret: "a-test-secret-that-is-long-enough-for-better-auth",
      baseURL,
      emailAndPassword: { enabled: true, minPasswordLength: MIN_PASSWORD_LENGTH, maxPasswordLength: MAX_PASSWORD_LENGTH },
      rateLimit: { enabled: false },
      plugins: [signInLockout({ store, now: () => start }), authFieldChecks()],
    });
    const email = `someone-${Math.random().toString(36).slice(2)}@example.com`;
    await auth.api.signUpEmail({ body: { name: "Someone", email, password } });

    async function post(path: string, body: Record<string, unknown>) {
      const response = await auth.handler(
        new Request(`${baseURL}/api/auth${path}`, {
          method: "POST",
          headers: { "content-type": "application/json", origin: baseURL },
          body: JSON.stringify(body),
        }),
      );
      return { status: response.status, body: (await response.json()) as Record<string, unknown> };
    }
    return { email, post, rows };
  }

  it("answers a bad sign-up with every bad field in the body", async () => {
    const { post } = await setUp();

    const { status, body } = await post(SIGN_UP, { name: " ", email: "not-an-email", password: "short" });

    expect(status).toBe(400);
    expect(body.code).toBe("INVALID_FIELDS");
    expect(body.fields).toEqual({ name: "NAME_REQUIRED", email: "INVALID_EMAIL", password: "PASSWORD_TOO_SHORT" });
  });

  it("still signs a good account up", async () => {
    const { post } = await setUp();

    const { status } = await post(SIGN_UP, { name: "New", email: "new-person@example.com", password });

    expect(status).toBe(200);
  });

  it("answers an unknown email and a wrong password alike", async () => {
    const { email, post } = await setUp();

    const unknown = await post(SIGN_IN, { email: "nobody@example.com", password: "not-the-password" });
    const wrong = await post(SIGN_IN, { email, password: "not-the-password" });

    expect(unknown).toEqual(wrong);
    expect(wrong.body.code).toBe("INVALID_EMAIL_OR_PASSWORD");
  });

  it("still counts a sign-in with bad fields towards the lockout", async () => {
    const { post, rows } = await setUp();

    const { body } = await post(SIGN_IN, { email: "not-an-email", password: "" });

    expect(body.fields).toEqual({ email: "INVALID_EMAIL", password: "PASSWORD_REQUIRED" });
    expect([...rows.values()]).toEqual([expect.objectContaining({ failures: 1 })]);
  });

  it("answers a locked email with the lockout, whatever the fields", async () => {
    const { email, post } = await setUp();
    for (let i = 0; i < 5; i++) await post(SIGN_IN, { email, password: "not-the-password" });

    const { status, body } = await post(SIGN_IN, { email, password: "" });

    expect(status).toBe(429);
    expect(body.code).toBe("SIGN_IN_LOCKED");
  });
});
