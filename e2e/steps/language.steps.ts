import { expect, type Locator, type Page } from "@playwright/test";

import { EMAIL_LABEL, LOG_IN_BUTTON, LOG_OUT_BUTTON, PASSWORD_LABEL } from "./auth.steps";
import { notesSection } from "./customers.steps";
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
  // In either language: on a shared computer the login page shows the previous person's (task 097).
  await page.getByLabel(EMAIL_LABEL).fill(account.email);
  await page.getByLabel(PASSWORD_LABEL).fill(account.password);
  await pacer.wait(SIGN_IN_PATH);
  await page.getByRole("button", { name: LOG_IN_BUTTON }).click();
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
  await page.getByRole("button", { name: LOG_OUT_BUTTON }).click();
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
    // The due date in the task's details under its heading, not any other date on the page. Found by its
    // datetime, not the "Due" word, which is in Hebrew here (task 098).
    const details = page.locator("section").filter({ has: page.getByRole("heading", { name: title, level: 1 }) });
    await expect(details.locator(`time[datetime="${due}"]`)).toHaveText(`${day}.${month}.${year}`);
  },
);

// Right to left (task 096). These steps read positions and computed styles, not words, so translating the page
// (tasks 097–100) doesn't touch them.

type Box = { left: number; right: number };

/** Where an element sits on screen; a zero-width element (an empty meter fill) still has a position. */
function boxOf(locator: Locator): Promise<Box> {
  return locator.evaluate((el) => {
    const { left, right } = el.getBoundingClientRect();
    return { left, right };
  });
}

// next/font names the family after the font with a hash ("__Heebo_1a2b3c"), then its fallback. The first family
// of <body> must be that font, and a face of it must have loaded (not only be named and fall back).
Then("the text is set in the {string} font", async ({ page }, font: string) => {
  await expect
    .poll(async () =>
      page.evaluate(() => getComputedStyle(document.body).fontFamily.split(",")[0]!.trim().replace(/^["']|["']$/g, "")),
    )
    .toContain(font);
  await expect
    .poll(async () =>
      page.evaluate(async (name) => {
        await document.fonts.ready;
        return [...document.fonts].some((face) => face.family.includes(name) && face.status === "loaded");
      }, font),
    )
    .toBe(true);
});

// The project board's columns (To do, In progress, Done) are the last regions of the Overview tab, side by side
// in one grid. The first in page order (To do) must be the one furthest right.
Then("the board's first column is on the right", async ({ page }) => {
  const lastColumn = page.getByRole("main").getByRole("region").last();
  await expect(lastColumn).toBeVisible();
  const columns = lastColumn.locator("xpath=../*").and(page.getByRole("region"));
  await expect(columns).toHaveCount(3);
  const first = await boxOf(columns.first());
  const last = await boxOf(columns.last());
  expect(first.left, "the first column is right of the last one").toBeGreaterThan(last.left);
});

// Each chart is a figure with a legend: its first legend item is right of its last one, and so is its first bar
// segment when the bar has two or more. Each progress meter fills from the track's right edge.
Then("every chart runs from the right", async ({ page }) => {
  const main = page.getByRole("main");
  const charts = main.getByRole("figure").filter({ has: page.getByRole("listitem") });
  await expect(charts.first()).toBeVisible();
  for (const chart of await charts.all()) {
    const name = (await chart.getAttribute("aria-label")) ?? "a chart";
    const legend = chart.getByRole("listitem");
    expect(await legend.count(), `${name} has a legend of two or more items`).toBeGreaterThanOrEqual(2);
    const firstItem = await boxOf(legend.first());
    const lastItem = await boxOf(legend.last());
    expect(firstItem.left, `${name}: the first legend item is right of the last`).toBeGreaterThan(lastItem.left);
    const segments = chart.getByRole("img");
    if ((await segments.count()) >= 2) {
      const firstSegment = await boxOf(segments.first());
      const lastSegment = await boxOf(segments.last());
      expect(firstSegment.left, `${name}: the first segment is right of the last`).toBeGreaterThan(lastSegment.left);
    }
  }
  for (const meter of await main.getByRole("progressbar").all()) {
    const name = (await meter.getAttribute("aria-label")) ?? "a meter";
    const { track, fill } = await meter.evaluate((el) => {
      const box = (node: Element) => {
        const { left, right } = node.getBoundingClientRect();
        return { left, right };
      };
      const filled = el.firstElementChild;
      return { track: box(el), fill: filled ? box(filled) : null };
    });
    expect(fill, `${name} has a fill`).not.toBeNull();
    expect(Math.abs(fill!.right - track.right), `${name} fills from the right edge of its track`).toBeLessThanOrEqual(1);
  }
});

// The note's own text, wherever it sits in the Notes list: `dir="auto"` gives it the direction of its first
// strong letter, so a Hebrew note resolves to right to left inside a left-to-right page.
Then("the note {string} reads right to left", async ({ page }, body: string) => {
  const note = notesSection(page).getByText(body, { exact: true });
  await expect(note).toBeVisible();
  await expect(note).toHaveCSS("direction", "rtl");
});

// A number with its unit ("12,345 V") reads number-then-unit on a right-to-left page: the element holding
// exactly that text resolves to left to right, however the page sets it (`dir="auto"`, `dir="ltr"`, `<bdi>`).
Then("the value {string} reads left to right", async ({ page }, text: string) => {
  const value = page.getByText(text, { exact: true });
  await expect(value).toBeVisible();
  await expect(value).toHaveCSS("direction", "ltr");
});

// Task 133. A typed name in a title is isolated (U+2066–U+2069) so it keeps its own direction; those marks are not
// part of what people read, so they are left out of the comparison.
Then("the browser tab title is {string}", async ({ page }, title: string) => {
  await expect.poll(async () => (await page.title()).replace(/[\u2066-\u2069]/g, "")).toBe(title);
});
