import { NextIntlClientProvider } from "next-intl";
import type { ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import en from "../../messages/en.json";
import he from "../../messages/he.json";

import type { AuthErrorKeys } from "./auth-error-key";
import { LoginFields, SignupFields } from "./auth-form-fields";

// What the login and sign-up forms show for a given `authErrors` result (task 097), with the real catalogues.
// Rendered to HTML in Node: the shell has no DOM test setup.

function render(children: ReactNode, locale: "en" | "he" = "en") {
  const messages = locale === "en" ? en : he;
  return renderToStaticMarkup(
    <NextIntlClientProvider locale={locale} messages={messages}>
      {children}
    </NextIntlClientProvider>,
  );
}

const alerts = (html: string) => [...html.matchAll(/<p role="alert"[^>]*>([^<]*)<\/p>/g)].map((match) => match[1]);
const NONE: AuthErrorKeys = { fields: {} };

describe("the sign-up fields", () => {
  it("show no alert without errors", () => {
    expect(alerts(render(<SignupFields errors={NONE} pending={false} />))).toEqual([]);
  });

  it("show each field's error by its field, with the password length filled in", () => {
    const errors: AuthErrorKeys = {
      fields: {
        name: "authErrors.nameRequired",
        email: "authErrors.emailInvalid",
        password: "authErrors.passwordTooShort",
      },
    };
    const html = render(<SignupFields errors={errors} pending={false} />);

    expect(alerts(html)).toEqual(["Enter a name", "Enter a valid email address", "Password must be at least 8 characters"]);
    expect(html).toContain('aria-describedby="name-error"');
    expect(html).toContain('aria-describedby="email-error"');
    expect(html).toContain('aria-describedby="password-error"');
  });

  it("fill in the password maximum", () => {
    const html = render(<SignupFields errors={{ fields: { password: "authErrors.passwordTooLong" } }} pending={false} />);

    expect(alerts(html)).toEqual(["Password must be at most 128 characters"]);
  });

  it("are in Hebrew in Hebrew", () => {
    const html = render(<SignupFields errors={{ fields: { email: "authErrors.emailInvalid" } }} pending={false} />, "he");

    expect(alerts(html)).toEqual(["יש להזין כתובת אימייל תקינה"]);
    expect(html).toContain(">יצירת חשבון</button>");
  });

  it("have a form, the browser's own checks off", () => {
    expect(render(<SignupFields errors={NONE} pending={false} />)).toMatch(/<form[^>]*novalidate/i);
  });
});

describe("the login fields", () => {
  it("show a wrong email or password as one alert for the form", () => {
    const html = render(<LoginFields errors={{ form: "authErrors.invalidCredentials", fields: {} }} pending={false} />);

    expect(alerts(html)).toEqual(["Invalid email or password"]);
    expect(html).not.toContain("aria-invalid");
  });

  it("show an empty password by the password field", () => {
    const html = render(<LoginFields errors={{ fields: { password: "authErrors.passwordRequired" } }} pending={false} />);

    expect(alerts(html)).toEqual(["Enter your password"]);
    expect(html).toContain('aria-describedby="password-error"');
  });

  it("disable the button while signing in", () => {
    expect(render(<LoginFields errors={NONE} pending />)).toMatch(/<button[^>]*disabled[^>]*>Log in<\/button>/);
  });
});
