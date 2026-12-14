import { expect, type Page } from "@playwright/test";

import { type Account, Given, origin, pacer, SIGN_IN_PATH, Then, When } from "./fixtures";
import { daysFromToday } from "./project-tasks.steps";

// Languages (task 094, ADR-0011). The choice is the `locale` cookie; without it the server reads Accept-Language.

// The server picks the language from the Accept-Language header, so the browser sends that header from now on.
// Chromium replaces an extra Accept-Language header with its own (from the context's `locale`), so the header is
// rewritten on the way out instead. Page routes run first: a page.route handler that calls route.continue() sends
// the request on without this context route, so those requests carry the browser's own Accept-Language. Combine
// this step with page.route steps only if the handler adds the header itself.
Given("my browser prefers {string}", async ({ context }, locale: string) => {
  await context.route("**/*", (route) =>
    route.continue({ headers: { ...route.request().headers(), "accept-language": locale } }),
  );
});

Given("my language cookie is set to {string}", async ({ context }, value: string) => {
  const { hostname } = new URL(origin);
  await context.addCookies([{ name: "locale", value, domain: hostname, path: "/" }]);
});

When("I choose the {string} language", async ({ page }, name: string) => {
  const option = page.getByRole("radiogroup", { name: "Language" }).getByRole("radio", { name, exact: true });
  await expect(option).toBeVisible();
  // The switch reloads the page; wait for it, so the next step doesn't act on the page being left.
  await Promise.all([page.waitForEvent("load"), option.click()]);
});

Then("the page is right to left", async ({ page }) => {
  await expect(page.locator("html")).toHaveAttribute("dir", "rtl");
});

Then("the page is left to right", async ({ page }) => {
  await expect(page.locator("html")).toHaveAttribute("dir", "ltr");
});

// Saved per user (task 095). Logging in goes through the login form, so the shell's sign-in sets the language.

/** Logs `account` in through the login form on `page` and waits for the dashboard to load. */
async function logInThroughForm(page: Page, account: Account) {
  await page.getByLabel("Email").fill(account.email);
  await page.getByLabel("Password").fill(account.password);
  await pacer.wait(SIGN_IN_PATH);
  await page.getByRole("button", { name: "Log in" }).click();
  // Wait for "load" like `goto` does, so the Then steps read the dashboard, not the login page.
  await page.waitForURL((url) => url.pathname === "/dashboard", { waitUntil: "load" });
}

// Another browser has none of this one's cookies: no session and no `locale` cookie, and it sends the same
// Accept-Language (the test browser's English). The scenario's Then steps read `page`, so the same page becomes
// that browser by dropping every cookie rather than opening a second context.
When("I log in from another browser", async ({ context, page, account }) => {
  await context.clearCookies();
  await page.goto("/login");
  await logInThroughForm(page, account);
});

// The teammate from `a teammate joins with the invite link`, on my browser (my page, after I logged out).
When("the teammate logs in on this browser", async ({ page, state }) => {
  const teammate = state.teammateAccount;
  if (!teammate) throw new Error("No earlier step made a teammate with an account");
  await page.waitForURL((url) => url.pathname === "/login", { waitUntil: "load" });
  await logInThroughForm(page, teammate);
});

// The teammate logged in on this browser, so they log out here too.
When("the teammate logs out", async ({ page }) => {
  await page.getByRole("button", { name: "Log out" }).click();
  await page.waitForURL((url) => url.pathname === "/login", { waitUntil: "load" });
});

// Dates by language (task 136). The expected text is worked out here from the UTC calendar day, not with Intl,
// so the check doesn't share the formatter it tests: he-IL writes a day as DD.MM.YYYY.
Then(
  "the task {string} shows the due date {int} days from today written day.month.year",
  async ({ page }, title: string, days: number) => {
    await expect(page.getByRole("heading", { name: title, level: 1 })).toBeVisible();
    const due = daysFromToday(days);
    const [year, month, day] = due.split("-");
    // The date next to the task's "Due" label, not any other date on the page.
    const dueLine = page.locator("span").filter({ hasText: /^\s*Due\s/ });
    await expect(dueLine.locator(`time[datetime="${due}"]`)).toHaveText(`${day}.${month}.${year}`);
  },
);
