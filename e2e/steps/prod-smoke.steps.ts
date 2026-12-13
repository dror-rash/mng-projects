import { expect } from "@playwright/test";

import { authPost, Given, SIGN_IN_PATH } from "./fixtures";

// The production smoke check (task 131): the standing test account, from the environment. Nothing here prints
// the email or the password: the deploy's log is public, and Playwright's error text would show a step's values.
Given("I am signed in as the production test account", async ({ page }) => {
  const email = process.env.SMOKE_EMAIL;
  const password = process.env.SMOKE_PASSWORD;
  if (!email || !password) {
    throw new Error("Set SMOKE_EMAIL and SMOKE_PASSWORD to run @prod-smoke (task 131).");
  }
  // authPost paces the sign-in against a deployment. page.request shares cookies with the browser context.
  const response = await authPost(page.request, SIGN_IN_PATH, { email, password });
  // A 429 is the sign-in lockout (task 090): 5 wrong passwords in 15 minutes, a stale secret or someone else's
  // tries (register SEC-61). Says so without any value.
  if (response.status() === 429) {
    throw new Error("The production test account is locked (task 090): too many failed sign-ins in 15 minutes. Check SMOKE_PASSWORD, then rerun later.");
  }
  expect(response.status(), "Signing in as the production test account").toBe(200);
});
