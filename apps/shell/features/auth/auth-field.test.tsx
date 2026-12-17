import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { AuthField } from "./auth-field";

// A login or sign-up field with its own error under it (task 097). Rendered to HTML in Node: the shell has no DOM
// test setup, and the field has no state of its own.
describe("AuthField", () => {
  it("is a labelled input without an error", () => {
    const html = renderToStaticMarkup(<AuthField id="email" label="Email" type="email" />);

    expect(html).toContain('<label for="email"');
    expect(html).toContain(">Email</label>");
    expect(html).toContain('name="email"');
    expect(html).not.toContain("aria-invalid");
    expect(html).not.toContain('role="alert"');
  });

  it("shows its error as an alert tied to the input", () => {
    const html = renderToStaticMarkup(<AuthField id="email" label="Email" type="email" error="Enter a valid email address" />);

    expect(html).toContain('aria-invalid="true"');
    expect(html).toContain('aria-describedby="email-error"');
    expect(html).toMatch(/<p role="alert"[^>]*id="email-error"[^>]*>Enter a valid email address<\/p>/);
  });
});
