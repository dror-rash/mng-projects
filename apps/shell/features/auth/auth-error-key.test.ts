import { describe, expect, it } from "vitest";

import en from "../../messages/en.json";
import he from "../../messages/he.json";

import { authErrorKey, authErrors } from "./auth-error-key";

// The lockout's English message in the API (task 090), which the catalogue keeps word for word.
const LOCKED_MESSAGE = "Too many failed sign-ins. Try again in 15 minutes.";

// The login and sign-up answers as catalogue keys (task 097): never the server's English message.

describe("authErrorKey", () => {
  it.each([
    ["INVALID_EMAIL", "authErrors.emailInvalid"],
    ["NAME_REQUIRED", "authErrors.nameRequired"],
    ["PASSWORD_TOO_SHORT", "authErrors.passwordTooShort"],
    ["PASSWORD_TOO_LONG", "authErrors.passwordTooLong"],
    ["PASSWORD_REQUIRED", "authErrors.passwordRequired"],
    ["USER_ALREADY_EXISTS_USE_ANOTHER_EMAIL", "authErrors.emailTaken"],
    ["INVALID_EMAIL_OR_PASSWORD", "authErrors.invalidCredentials"],
    ["SIGN_IN_LOCKED", "authErrors.locked"],
  ])("maps %s to %s", (code, key) => {
    expect(authErrorKey(code, "login")).toBe(key);
    expect(authErrorKey(code, "signup")).toBe(key);
  });

  it("falls back to the form's own message for an unknown or missing code", () => {
    expect(authErrorKey("SOMETHING_NEW", "login")).toBe("authErrors.loginFailed");
    expect(authErrorKey(undefined, "login")).toBe("authErrors.loginFailed");
    expect(authErrorKey("SOMETHING_NEW", "signup")).toBe("authErrors.signupFailed");
  });

  it("doesn't take an inherited property for a code", () => {
    expect(authErrorKey("toString", "login")).toBe("authErrors.loginFailed");
  });
});

describe("authErrors", () => {
  it("puts each of INVALID_FIELDS' fields by its field", () => {
    const error = {
      code: "INVALID_FIELDS",
      status: 400,
      message: "Check the fields",
      fields: { name: "NAME_REQUIRED", email: "INVALID_EMAIL", password: "PASSWORD_TOO_SHORT" },
    };

    expect(authErrors(error, "signup")).toEqual({
      fields: {
        name: "authErrors.nameRequired",
        email: "authErrors.emailInvalid",
        password: "authErrors.passwordTooShort",
      },
    });
  });

  it("ignores unknown fields in INVALID_FIELDS", () => {
    const error = { code: "INVALID_FIELDS", status: 400, fields: { email: "INVALID_EMAIL", extra: "INVALID_EMAIL" } };

    expect(authErrors(error, "signup")).toEqual({ fields: { email: "authErrors.emailInvalid" } });
  });

  it("shows an unknown field code in INVALID_FIELDS as the form's fallback, not under the field", () => {
    const error = { code: "INVALID_FIELDS", status: 400, fields: { name: "NAME_REQUIRED", email: "WHAT" } };

    expect(authErrors(error, "signup")).toEqual({
      form: "authErrors.signupFailed",
      fields: { name: "authErrors.nameRequired" },
    });
  });

  it("shows a form error when INVALID_FIELDS names no field", () => {
    expect(authErrors({ code: "INVALID_FIELDS", status: 400 }, "signup")).toEqual({
      form: "authErrors.signupFailed",
      fields: {},
    });
  });

  it.each([
    ["INVALID_EMAIL", "email", "authErrors.emailInvalid"],
    ["PASSWORD_TOO_SHORT", "password", "authErrors.passwordTooShort"],
    ["PASSWORD_TOO_LONG", "password", "authErrors.passwordTooLong"],
    ["USER_ALREADY_EXISTS_USE_ANOTHER_EMAIL", "email", "authErrors.emailTaken"],
  ])("puts Better Auth's own %s by the %s field", (code, field, key) => {
    expect(authErrors({ code, status: 400, message: "English" }, "signup")).toEqual({ fields: { [field]: key } });
  });

  it("keeps a wrong email or password one message for the form", () => {
    const error = { code: "INVALID_EMAIL_OR_PASSWORD", status: 401, message: "Invalid email or password" };

    expect(authErrors(error, "login")).toEqual({ form: "authErrors.invalidCredentials", fields: {} });
  });

  it("shows the lockout as one message for the form", () => {
    const error = { code: "SIGN_IN_LOCKED", status: 429, message: "Too many failed sign-ins. Try again in 15 minutes." };

    expect(authErrors(error, "login")).toEqual({ form: "authErrors.locked", fields: {} });
  });

  it("says too many requests for a 429 without a code (the per-address rate limit)", () => {
    expect(authErrors({ status: 429, message: "Too many requests" }, "login")).toEqual({
      form: "authErrors.tooManyRequests",
      fields: {},
    });
  });

  it("falls back to the form's message for anything else, never the server's message", () => {
    const error = { code: "FAILED_TO_CREATE_USER", status: 500, message: "Some English from the server" };

    expect(authErrors(error, "signup")).toEqual({ form: "authErrors.signupFailed", fields: {} });
    expect(authErrors({ status: 0 }, "login")).toEqual({ form: "authErrors.loginFailed", fields: {} });
    expect(JSON.stringify(authErrors(error, "signup"))).not.toContain("English");
  });
});

describe("the catalogue", () => {
  const codes = [
    "INVALID_EMAIL",
    "NAME_REQUIRED",
    "PASSWORD_TOO_SHORT",
    "PASSWORD_TOO_LONG",
    "PASSWORD_REQUIRED",
    "USER_ALREADY_EXISTS_USE_ANOTHER_EMAIL",
    "INVALID_EMAIL_OR_PASSWORD",
    "SIGN_IN_LOCKED",
    undefined,
  ];
  const keys = [
    ...codes.flatMap((code) => [authErrorKey(code, "login"), authErrorKey(code, "signup")]),
    authErrors({ status: 429 }, "login").form!,
  ];

  it.each([
    ["en", en],
    ["he", he],
  ])("has a message for every key in %s", (_, messages) => {
    for (const key of keys) {
      const [namespace, name] = key.split(".");
      expect((messages as Record<string, Record<string, string>>)[namespace!]?.[name!], key).toEqual(expect.any(String));
    }
  });

  it("keeps today's English texts", () => {
    expect(en.authErrors.invalidCredentials).toBe("Invalid email or password");
    expect(en.authErrors.locked).toBe(LOCKED_MESSAGE);
  });

  it("names the password length rule's numbers as placeholders", () => {
    expect(en.authErrors.passwordTooShort).toContain("{min}");
    expect(en.authErrors.passwordTooLong).toContain("{max}");
  });
});
