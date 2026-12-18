import { expect, type Locator, type Page } from "@playwright/test";
import { sql } from "@repo/db";
import { getMaintenanceDb } from "@repo/db/maintenance";

import { Given, type ScenarioState, Then, userId, When } from "./fixtures";
import { ids, idOf, pageOf } from "./partner-access.steps";
import { myRecordId } from "./sites.steps";
import { myDecoy } from "./workers.steps";

// Project stages (task 101, ADR-0012).

/** The stored value of a stage label ("In work" -> "in_work"), as ADR-0012 names them. */
const stageValue = (label: string) => label.trim().toLowerCase().replace(/\s+/g, "_");

/** A day in UTC ("YYYY-MM-DD"), `daysAgo` before today. */
const utcDay = (daysAgo = 0) => new Date(Date.now() - daysAgo * 86_400_000).toISOString().slice(0, 10);

const escape = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/** A project this scenario wrote (the leak workspace), else one of mine by its name. */
async function projectId(page: Page, state: ScenarioState, name: string) {
  return state.ids?.[name] ?? myRecordId(page, "project", name);
}

// A stage set in the database, as the stage form would have set it today: the project's stage and its history row.
Given("the project {string} is at the stage {string}", async ({ page, state }, project: string, stage: string) => {
  const db = getMaintenanceDb();
  const id = await projectId(page, state, project);
  const [from] = (await db.execute<{ stage: string }>(sql`select stage from project where id = ${id}`)).rows;
  await db.execute(sql`update project set stage = ${stageValue(stage)} where id = ${id}`);
  await db.execute(
    sql`insert into project_stage_change (id, project_id, from_stage, to_stage, changed_at)
        values (${crypto.randomUUID()}, ${id}, ${from?.stage ?? null}, ${stageValue(stage)}, now())`,
  );
});

// The stage bar (task 121): a group named "Stages" (Hebrew "שלבים") at the top of the project page, its phases
// headings, its stages the innermost list items in order. A done stage says "done" to screen readers (text, or the
// label of its check), the current one carries `aria-current="step"`; for whoever can change the project every
// other stage is a submit button named by the stage (a done one's name may end in "done").
const stageBar = (page: Page) => {
  const name = /^(Stages|שלבים)$/;
  return page.getByRole("group", { name }).or(page.getByRole("navigation", { name }));
};

/** The bar's stages, one innermost list item each (a phase may be a list item holding its own list). */
const barStages = (page: Page) => stageBar(page).getByRole("listitem").filter({ hasNot: page.getByRole("listitem") });

/** The stage's item on the bar: its text is the stage's name, maybe with "done". */
const barStage = (page: Page, stage: string) =>
  barStages(page).filter({ hasText: new RegExp(`^\\W*${escape(stage)}(?:\\W+done)?\\W*$`, "i") });

/** The bar's button that moves the project to `stage` (exact: "Quote" never matches "Move to Quote"). */
const stageButton = (page: Page, stage: string) =>
  stageBar(page).getByRole("button", { name: new RegExp(`^${escape(stage)}(?:\\W+done)?$`, "i") });

/** What says a stage is done: "done" in its text, or a label with "done" (its check). */
const doneMark = (item: Locator) => item.getByText(/\bdone\b/i).or(item.locator('[aria-label~="done" i]'));

When("I change the stage to {string}", async ({ page }, stage: string) => {
  await pressButton(page, stageButton(page, stage));
});

/** Presses a button that submits a form and waits for the post's response. */
async function pressButton(page: Page, button: Locator) {
  await expect(button).toBeVisible();
  await Promise.all([page.waitForResponse((r) => r.request().method() === "POST"), button.click()]);
}

/** Puts `value` in what a bar button posts as the stage: its own value when it is named "stage", else its form's field. */
async function setPostedStage(button: Locator, value: string) {
  await button.evaluate((element, stage) => {
    const pressed = element as HTMLButtonElement;
    const field = pressed.name === "stage" ? pressed : pressed.form?.querySelector<HTMLInputElement>('input[name="stage"]');
    if (!field) throw new Error("the stage button posts no stage field");
    field.value = stage;
  }, value);
}

/** Puts `id` in the hidden project id of a bar button's form. */
async function setPostedProject(button: Locator, id: string) {
  await button.evaluate((element, value) => {
    const field = (element as HTMLButtonElement).form?.querySelector<HTMLInputElement>('input[name="projectId"]');
    if (!field) throw new Error("the stage button's form has no project id");
    field.value = value;
  }, id);
}

Then("the stage bar shows the phases {string}", async ({ page }, phases: string) => {
  await expect(stageBar(page).getByRole("heading")).toHaveText(phases.split(",").map((phase) => phase.trim()));
});

Then(
  "the stage bar shows {string} done, {string} current and {string} ahead",
  async ({ page }, done: string, current: string, ahead: string) => {
    const list = (names: string) => names.split(",").map((name) => name.trim());
    const all = [...list(done), current, ...list(ahead)];
    await expect(barStages(page)).toHaveCount(all.length);
    for (const [index, stage] of all.entries()) {
      await expect(barStages(page).nth(index), `stage ${index + 1}`).toContainText(stage);
    }
    for (const stage of list(done)) {
      const item = barStage(page, stage);
      await expect(doneMark(item).first(), `"${stage}" is done`).toBeAttached();
      await expect(item.locator('[aria-current="step"]').or(item.and(page.locator('[aria-current="step"]')))).toHaveCount(0);
    }
    const now = stageBar(page).locator('[aria-current="step"]');
    await expect(now).toHaveCount(1);
    await expect(now).toContainText(current);
    await expect(doneMark(barStage(page, current))).toHaveCount(0);
    for (const stage of list(ahead)) {
      const item = barStage(page, stage);
      await expect(item).toHaveCount(1);
      await expect(doneMark(item), `"${stage}" is ahead`).toHaveCount(0);
      await expect(item.locator('[aria-current="step"]').or(item.and(page.locator('[aria-current="step"]')))).toHaveCount(0);
    }
  },
);

// A tampered form: the first stage button on the bar, the stage it posts changed to `stage`.
When("I move the project to the stage {string} by editing the page", async ({ page }, stage: string) => {
  const button = stageBar(page).getByRole("button").first();
  await expect(button).toBeVisible();
  await setPostedStage(button, stage);
  await pressButton(page, button);
});

/**
 * The bar is shown with its current stage, without a button, and the "Next step" card has no "Move to" button
 * (the task board's "Move to <status>" buttons are a worker's, task 005).
 */
async function expectNoStageMoves(page: Page) {
  await expect(stageBar(page).locator('[aria-current="step"]')).toBeVisible();
  await expect(stageBar(page).getByRole("button")).toHaveCount(0);
  await expect(nextStep(page)).toBeVisible();
  await expect(nextStep(page).getByRole("button", { name: /^(Move to|העבר ל)/ })).toHaveCount(0);
}

Then("I can't move the project to another stage", async ({ page }) => {
  await expectNoStageMoves(page);
});

Then("the auditor can't move the project to another stage", async ({ people, state }) => {
  await expectNoStageMoves(await pageOf(state, people, "auditor"));
});

// The question's "Cancel" ("I press" would also match "Cancel project"): a button, or a link back to the page.
When("I cancel the move", async ({ page }) => {
  const cancel = nextStep(page)
    .getByRole("button", { name: "Cancel", exact: true })
    .or(nextStep(page).getByRole("link", { name: "Cancel", exact: true }));
  await cancel.click();
});

Then("the {string} section has no button starting with {string}", async ({ page }, section: string, start: string) => {
  const region = page.getByRole("region", { name: section, exact: true });
  await expect(region).toBeVisible();
  await expect(region.getByRole("button", { name: new RegExp(`^${escape(start)}`) })).toHaveCount(0);
});

// "<Stage> since <date>", the date a <time datetime="YYYY-MM-DD"> like the other calendar days the pages show.
// Today or yesterday in UTC, so a scenario that runs across midnight UTC still passes.
Then("the project shows {string} since today", async ({ page }, stage: string) => {
  const line = page
    .getByRole("main")
    .locator(`:has(> time[datetime="${utcDay()}"]), :has(> time[datetime="${utcDay(1)}"])`)
    .filter({ hasText: new RegExp(`^\\s*${escape(stage)} since\\b`) });
  await expect(line.first()).toBeVisible();
});

Then("I see no {string} button", async ({ page }, name: string) => {
  // Wait for the page, then look for the button.
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  await expect(page.getByRole("button", { name, exact: true })).toHaveCount(0);
});

/**
 * Opens a decoy project of mine (a workspace of mine, where I can press every button) at the stored stage `stage`,
 * its checklist cleared. Workers, auditors and the other partner's users get a real form this way, not one they
 * never see.
 */
async function openDecoyAt(page: Page, state: ScenarioState, stage: string) {
  const db = getMaintenanceDb();
  if (!state.ids?.Decoy) {
    ids(state).me ??= await userId(page);
    ids(state).Decoy = (await myDecoy(state)).projectId;
  }
  const decoy = state.ids!.Decoy!;
  await db.execute(sql`update project set stage = ${stage} where id = ${decoy}`);
  await db.execute(sql`delete from project_checklist_tick where project_id = ${decoy}`);
  await page.goto(`/dashboard/projects/${decoy}`);
  await expect(stageBar(page).locator('[aria-current="step"]')).toBeVisible();
}

/** The stored stage of a project this scenario wrote or one of mine. */
async function storedStage(page: Page, state: ScenarioState, project: string) {
  const id = await projectId(page, state, project);
  const [row] = (await getMaintenanceDb().execute<{ stage: string }>(sql`select stage from project where id = ${id}`)).rows;
  return row!.stage;
}

// A tampered form: the stage's button on the bar of a decoy of mine (at another stage, so the button is there), its
// hidden project id set to the project's (`state.replay` posts it again with another id).
When("I post a stage change of {string} to {string}", async ({ page, state }, project: string, stage: string) => {
  state.replay = async (id) => {
    await openDecoyAt(page, state, stageValue(stage) === "inquiry" ? "quote" : "inquiry");
    const button = stageButton(page, stage);
    await setPostedProject(button, id);
    await pressButton(page, button);
  };
  await state.replay(idOf(state, project));
});

/** The "Next step" card's "Move to <next stage>" button. */
const moveToButton = (page: Page) => nextStep(page).getByRole("button", { name: /^Move to\b/ });

/**
 * A tampered "Move to" form from a decoy of mine at the project's stage, its checklist open: without `confirm` the
 * "Move to" button's own form, with it the question's "Move anyway" form (the decoy asks first), its hidden project
 * id set to `id`.
 */
async function postMoveFromDecoy(page: Page, state: ScenarioState, stage: string, id: string, confirm: boolean) {
  await openDecoyAt(page, state, stage);
  let button = moveToButton(page);
  if (confirm) {
    await pressButton(page, button);
    button = nextStep(page).getByRole("button", { name: "Move anyway", exact: true });
  }
  await setPostedProject(button, id);
  await pressButton(page, button);
}

async function postMove(page: Page, state: ScenarioState, project: string, confirm: boolean) {
  const stage = await storedStage(page, state, project);
  state.replay = (id) => postMoveFromDecoy(page, state, stage, id, confirm);
  await state.replay(idOf(state, project));
}

When('I post "Move to" on {string}', async ({ page, state }, project: string) => {
  await postMove(page, state, project, false);
});

When('I post "Move anyway" on {string}', async ({ page, state }, project: string) => {
  await postMove(page, state, project, true);
});

// The bar's current stage: the bar lists every stage name, so the text alone says nothing.
Then("the admin sees the project at the stage {string}", async ({ people, state }, stage: string) => {
  const admin = await pageOf(state, people, "admin");
  await expect(stageBar(admin).locator('[aria-current="step"]')).toHaveText(stage);
});

// The project page stays open in this tab while another tab presses a stage on the bar.
When("the project {string} is moved to {string} in another tab", async ({ context, page }, project: string, stage: string) => {
  const tab = await context.newPage();
  await tab.goto(page.url());
  await expect(tab.getByRole("heading", { name: project, level: 1 })).toBeVisible();
  await pressButton(tab, stageButton(tab, stage));
  await expect(stageBar(tab).locator('[aria-current="step"]')).toHaveText(stage);
  await tab.close();
});

// Stage checklists and "whose move" (task 120, ADR-0014). The "Next step" section lists the current stage's
// items, one list item each; whoever can change the project has a toggle button (`aria-pressed`) in each.

/** The checklist's item keys by their English text (task 120's table), for the rows a Given writes. */
const CHECKLIST_KEYS: Record<string, string> = {
  "Customer and site details recorded": "inquiry.details_recorded",
  "Inquiry logged in the communications log": "inquiry.logged",
  "Materials and labour costed": "quote.costed",
  "Quote sent to the customer": "quote.sent",
  "Customer accepted the quote": "quote.accepted",
  "Work order from an authorised person at the customer": "ordered.work_order",
  "Payment terms agreed": "ordered.payment_terms",
  "Work date set": "scheduled.date_set",
  "Crew assigned": "scheduled.crew_assigned",
  "Customer confirmed the date": "scheduled.customer_confirmed",
  "Site visits done": "in_work.visits_done",
  "Materials from suppliers reported on the project": "in_work.materials_reported",
  "Field reports handed over to the office": "in_work.reports_handed_over",
  "Report prepared in the office": "reporting.prepared",
  "Report sent to the customer": "reporting.sent",
  "Customer confirmed receiving the report": "reporting.received",
  "Bill or invoice prepared": "billing.prepared",
  "Sent to the customer": "billing.sent",
  "Customer confirmed receipt": "billing.received",
  "Work-completion report prepared and sent": "closed.completion_report",
};

// Named by its heading, "Next step" or, in Hebrew, "הצעד הבא" (task 120).
const nextStep = (page: Page) => page.getByRole("region", { name: /^(Next step|הצעד הבא)$/ });

/** The checklist item that starts with `label` (its party tag and who ticked it follow). */
const checklistItem = (page: Page, label: string) =>
  nextStep(page)
    .getByRole("listitem")
    .filter({ hasText: new RegExp(`^\\s*${escape(label)}`) });

const tickButton = (page: Page, label: string) => checklistItem(page, label).getByRole("button");

async function toggle(page: Page, state: ScenarioState, label: string, from: "true" | "false") {
  const button = tickButton(page, label);
  await expect(button).toHaveAttribute("aria-pressed", from);
  await button.click();
  // The new state, or the refusal when the project went away meanwhile (a later step checks which).
  const flipped = button.and(page.locator(`[aria-pressed="${from === "true" ? "false" : "true"}"]`));
  // The error page's heading, in English or Hebrew (task 133).
  const errorPage = page.getByRole("heading", { name: /^(Something went wrong|משהו השתבש)$/, level: 1 });
  await expect(flipped.or(errorPage)).toBeVisible();
  // The same press with a made-up project id, for "the same as with a made-up id".
  state.replay = (id) => postFromDecoy(page, state, label, id, from === "false");
}

When("I tick {string}", async ({ page, state }, label: string) => {
  await toggle(page, state, label, "false");
});

When("I untick {string}", async ({ page, state }, label: string) => {
  await toggle(page, state, label, "true");
});

Then("the checklist items are {string}", async ({ page }, labels: string) => {
  await expect(nextStep(page).getByRole("listitem")).toHaveText(
    labels.split(",").map((label) => new RegExp(`^\\s*${escape(label.trim())}`)),
  );
});

Then("{string} is ticked by me today", async ({ page }, label: string) => {
  const [me] = (await getMaintenanceDb().execute<{ name: string }>(sql`select name from "user" where id = ${await userId(page)}`)).rows;
  const item = checklistItem(page, label);
  await expect(item.getByRole("button")).toHaveAttribute("aria-pressed", "true");
  await expect(item).toContainText(`${me!.name},`);
  await expect(item.locator(`time[datetime="${utcDay()}"], time[datetime="${utcDay(1)}"]`)).toHaveCount(1);
});

Then("{string} is not ticked", async ({ page }, label: string) => {
  const item = checklistItem(page, label);
  await expect(item.getByRole("button")).toHaveAttribute("aria-pressed", "false");
  await expect(item.locator("time")).toHaveCount(0);
});

/** The checklist is shown, and none of its items has a button. */
async function expectNoTickButtons(page: Page) {
  await expect(nextStep(page).getByRole("listitem").first()).toBeVisible();
  await expect(nextStep(page).getByRole("listitem").getByRole("button")).toHaveCount(0);
}

Then("I can't tick the checklist", async ({ page }) => {
  await expectNoTickButtons(page);
});

Then("the auditor can't tick the checklist", async ({ people, state }) => {
  await expectNoTickButtons(await pageOf(state, people, "auditor"));
});

/**
 * A tick as the item's button would write it, by an admin of the project's workspace: the leak workspace's admin,
 * else me (my own projects' workspace is mine); `daysAgo` sets its time that many days back, else now.
 */
async function insertTick(page: Page, state: ScenarioState, label: string, project: string, daysAgo?: number) {
  const key = CHECKLIST_KEYS[label];
  expect(key, `no checklist item "${label}"`).toBeDefined();
  const id = await projectId(page, state, project);
  const by = state.ids?.Admin ?? (await userId(page));
  // A UTC ISO string: node-postgres would send a Date in the runner's local time, which a `timestamp` keeps as is.
  const tickedAt = daysAgo === undefined ? sql`now()` : sql`${new Date(Date.now() - daysAgo * 86_400_000).toISOString()}`;
  await getMaintenanceDb().execute(
    sql`insert into project_checklist_tick (project_id, item, ticked_by, ticked_at) values (${id}, ${key}, ${by}, ${tickedAt})`,
  );
}

Given("the checklist item {string} of {string} is ticked", async ({ page, state }, label: string, project: string) => {
  await insertTick(page, state, label, project);
});

// The same tick, that many days ago (task 124).
Given(
  "the checklist item {string} of {string} was ticked {int} days ago",
  async ({ page, state }, label: string, project: string, days: number) => {
    await insertTick(page, state, label, project, days);
  },
);

/**
 * A tampered form: the item's tick (`tick`) or untick button on a project of my own where I can press it (a decoy
 * in a workspace of mine, at the item's stage, the item ticked for an untick), its hidden project id set to `id`.
 * Workers, auditors and the other partner's users get a real form this way, not one they never see.
 */
async function postFromDecoy(page: Page, state: ScenarioState, label: string, id: string, tick: boolean) {
  const key = CHECKLIST_KEYS[label];
  expect(key, `no checklist item "${label}"`).toBeDefined();
  const db = getMaintenanceDb();
  if (!state.ids?.Decoy) {
    ids(state).me ??= await userId(page);
    ids(state).Decoy = (await myDecoy(state)).projectId;
  }
  const decoy = state.ids!.Decoy!;
  await db.execute(sql`update project set stage = ${key!.split(".")[0]} where id = ${decoy}`);
  await db.execute(sql`delete from project_checklist_tick where project_id = ${decoy}`);
  if (!tick) {
    await db.execute(sql`insert into project_checklist_tick (project_id, item, ticked_by) values (${decoy}, ${key}, ${idOf(state, "me")})`);
  }
  await page.goto(`/dashboard/projects/${decoy}`);
  const button = tickButton(page, label);
  await expect(button).toHaveAttribute("aria-pressed", tick ? "false" : "true");
  await button
    .locator("xpath=ancestor::form[1]")
    .locator('input[name="projectId"]')
    .evaluate((input, value) => {
      (input as HTMLInputElement).value = value;
    }, id);
  await Promise.all([page.waitForResponse((r) => r.request().method() === "POST"), button.click()]);
}

When("I post a tick of {string} on {string}", async ({ page, state }, label: string, project: string) => {
  state.replay = (id) => postFromDecoy(page, state, label, id, true);
  await state.replay(idOf(state, project));
});

When("I post an untick of {string} on {string}", async ({ page, state }, label: string, project: string) => {
  state.replay = (id) => postFromDecoy(page, state, label, id, false);
  await state.replay(idOf(state, project));
});

// The project page stays open in this tab while another tab deletes the project.
When("the project {string} is deleted in another tab", async ({ context, page }, project: string) => {
  const tab = await context.newPage();
  await tab.goto(page.url());
  await expect(tab.getByRole("heading", { name: project, level: 1 })).toBeVisible();
  // In English or Hebrew (task 133): the tab has the page's language.
  await tab.getByRole("link", { name: /^(Delete project|מחיקת הפרויקט)$/ }).click();
  await Promise.all([
    tab.waitForResponse((r) => r.request().method() === "POST"),
    tab.getByRole("button", { name: /^(Yes, delete project|כן, למחוק את הפרויקט)$/ }).click(),
  ]);
  await expect(tab.getByRole("heading", { name: project, level: 1 })).toHaveCount(0);
  await tab.close();
});
