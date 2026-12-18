import { describe, expect, it, vi } from "vitest";

import { MAX_PASSWORD_LENGTH, MIN_PASSWORD_LENGTH } from "./error-codes";
import { authOptions } from "./options";

// The plugins' before hooks run in this order (task 097): the lockout counts every sign-in attempt and answers a
// locked email before the field checks look at the body. field-checks.test.ts runs the pair through Better Auth.
describe("the auth options", () => {
  // The pool is lazy, so nothing connects; the URL only satisfies the config check (`pnpm test` has no .env in CI).
  vi.stubEnv("DATABASE_URL", "postgres://unused@localhost:5432/unused");
  const options = authOptions({ BETTER_AUTH_SECRET: "a-test-secret-that-is-long-enough", NODE_ENV: "test" });

  it("runs the lockout, then the field checks, then the sign-in language and the auth events", () => {
    expect(options.plugins.map((plugin) => plugin.id)).toEqual([
      "sign-in-lockout",
      "auth-field-checks",
      "sign-in-language",
      "auth-events",
    ]);
  });

  it("sets the password length rule the forms' messages name", () => {
    expect(options.emailAndPassword).toMatchObject({
      minPasswordLength: MIN_PASSWORD_LENGTH,
      maxPasswordLength: MAX_PASSWORD_LENGTH,
    });
  });

  // The unit tests' cheap hasher (`test-password.ts`, task 143) must never reach production.
  it("keeps Better Auth's own password hashing (scrypt)", () => {
    expect(options.emailAndPassword).not.toHaveProperty("password");
  });
});
