import { describe, expect, it } from "vitest";

import type { AuthErrorKeys } from "./auth-error-key";
import { submitAuth } from "./submit-auth";

// One login or sign-up submit (task 097): old errors go first, then the answer's, if any.
describe("submitAuth", () => {
  it("clears the old errors before sending, then shows the answer's", async () => {
    const shown: AuthErrorKeys[] = [];
    const sent: string[] = [];

    const ok = await submitAuth(
      "signup",
      async () => {
        sent.push(`sent after ${shown.length} updates`);
        return { error: { code: "INVALID_FIELDS", status: 400, fields: { name: "NAME_REQUIRED" } } };
      },
      (errors) => shown.push(errors),
    );

    expect(ok).toBe(false);
    expect(sent).toEqual(["sent after 1 updates"]);
    expect(shown).toEqual([{ fields: {} }, { fields: { name: "authErrors.nameRequired" } }]);
  });

  it("succeeds with the errors cleared", async () => {
    const shown: AuthErrorKeys[] = [];

    const ok = await submitAuth("login", async () => ({ error: null }), (errors) => shown.push(errors));

    expect(ok).toBe(true);
    expect(shown).toEqual([{ fields: {} }]);
  });
});
