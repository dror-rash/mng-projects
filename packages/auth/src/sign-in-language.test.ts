import { betterAuth } from "better-auth";
import { memoryAdapter } from "better-auth/adapters/memory";
import { describe, expect, it, vi } from "vitest";

import { signInLanguage } from "./sign-in-language";
import { testPassword } from "./test-password";

// The language at sign-in (task 095): a successful sign-in always overwrites the `locale` cookie, with the
// saved choice when there is one, otherwise with the browser's language, never the previous person's cookie.
// Through Better Auth's sign-in (a hook after /sign-in/email), with the in-memory adapter and saved choices in
// memory. Reading them from `user_preference` is tested in @repo/db's user-preference tests.

const baseURL = "http://localhost:3000";
const password = "correct-horse-battery";

async function setUp(saved: Record<string, string> = {}, failing = false) {
  const auth = betterAuth({
    database: memoryAdapter({ user: [], session: [], account: [], verification: [] }),
    secret: "a-test-secret-that-is-long-enough-for-better-auth",
    baseURL,
    emailAndPassword: { enabled: true, password: testPassword },
    rateLimit: { enabled: false },
    plugins: [
      signInLanguage({
        savedLocale: async (userId) => {
          if (failing) throw new Error("database down");
          return saved[userId] ?? null;
        },
      }),
    ],
  });
  const email = `someone-${Math.random().toString(36).slice(2)}@example.com`;
  const { user } = await auth.api.signUpEmail({ body: { name: "Someone", email, password } });

  async function post(path: string, body: Record<string, string>, headers: Record<string, string> = {}) {
    return auth.handler(
      new Request(`${baseURL}/api/auth${path}`, {
        method: "POST",
        headers: { "content-type": "application/json", origin: baseURL, ...headers },
        body: JSON.stringify(body),
      }),
    );
  }
  /** Signs in from a browser that sends `headers`; returns the status and the `locale` cookie it set, if any. */
  async function signIn(headers: Record<string, string> = {}, withPassword = password) {
    const response = await post("/sign-in/email", { email, password: withPassword }, headers);
    const locale = response.headers
      .getSetCookie()
      .find((cookie) => cookie.startsWith("locale="));
    return { status: response.status, locale };
  }
  return { userId: user.id, email, post, signIn, saved };
}

describe("signing in", () => {
  it("sets the saved language over the browser's and the old cookie", async () => {
    const { userId, signIn, saved } = await setUp();
    saved[userId] = "he";

    const { status, locale } = await signIn({ "accept-language": "en-US", cookie: "locale=en" });

    expect(status).toBe(200);
    expect(locale).toMatch(/^locale=he;/);
  });

  it("sets the browser's language without a saved choice, not the previous person's cookie", async () => {
    const { signIn } = await setUp();

    expect((await signIn({ "accept-language": "he-IL,he;q=0.9", cookie: "locale=en" })).locale).toMatch(/^locale=he;/);
    expect((await signIn({ "accept-language": "fr-FR", cookie: "locale=he" })).locale).toMatch(/^locale=en;/);
  });

  it("sets English for a saved value it doesn't know", async () => {
    const { userId, signIn, saved } = await setUp();
    saved[userId] = 'he" onload="x';

    expect((await signIn({ "accept-language": "en-US" })).locale).toMatch(/^locale=en;/);
  });

  it("sets the cookie site-wide for a year, readable by the switch", async () => {
    const { signIn } = await setUp();

    const { locale } = await signIn({ "accept-language": "he-IL" });

    expect(locale).toMatch(/; Path=\//i);
    expect(locale).toMatch(/; Max-Age=31536000/i);
    expect(locale).toMatch(/; SameSite=Lax/i);
    expect(locale).not.toMatch(/HttpOnly/i);
  });

  it("sets the browser's language when the saved choice can't be read", async () => {
    const { signIn } = await setUp({}, true);

    const { status, locale } = await signIn({ "accept-language": "he-IL", cookie: "locale=en" });

    expect(status).toBe(200);
    expect(locale).toMatch(/^locale=he;/);
  });

  it("warns when the saved choice can't be read, without naming the person", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => undefined);
    try {
      const { userId, email, signIn } = await setUp({}, true);

      await signIn({ "accept-language": "he-IL" });

      expect(warn).toHaveBeenCalledOnce();
      const logged = JSON.stringify(warn.mock.calls[0], (_key, value) => (value instanceof Error ? value.message : value));
      expect(logged).not.toContain(userId);
      expect(logged).not.toContain(email);
    } finally {
      warn.mockRestore();
    }
  });

  it("leaves the cookie alone when the sign-in fails", async () => {
    const { signIn } = await setUp();

    const { status, locale } = await signIn({ "accept-language": "he-IL" }, "not-the-password");

    expect(status).toBe(401);
    expect(locale).toBeUndefined();
  });
});

describe("signing up", () => {
  it("leaves the cookie alone", async () => {
    const { post } = await setUp();

    const response = await post(
      "/sign-up/email",
      { name: "Another", email: `another-${Math.random().toString(36).slice(2)}@example.com`, password },
      { "accept-language": "he-IL" },
    );

    expect(response.status).toBe(200);
    expect(response.headers.getSetCookie().find((cookie) => cookie.startsWith("locale="))).toBeUndefined();
  });
});
