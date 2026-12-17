import { expect, type Page } from "@playwright/test";
import { sql } from "@repo/db";
import { getMaintenanceDb } from "@repo/db/maintenance";

// Every project is at one of its customer's sites (task 055, enforced by the database since task 071).
// Steps that only need "a project" choose a customer and a site on the project form with these helpers,
// and steps that write a project straight to the database give it a site; no steps are defined here.
// The helpers find the form's fields by their names, not their labels, so they work in any language (task 098).

/** The customer used when a scenario names none, and its site. */
export const EVERYDAY_CUSTOMER = "Everyday Client";
export const EVERYDAY_SITE = "Everyday site";

/** The workspace the project form on `page` posts to. */
async function formWorkspaceId(page: Page) {
  const input = page.locator('form input[name="workspaceId"]');
  await expect(input).toHaveCount(1);
  return (await input.inputValue())!;
}

async function customerIdIn(workspaceId: string, name: string) {
  const { rows } = await getMaintenanceDb().execute<{ id: string }>(
    sql`select id from organization where workspace_id = ${workspaceId} and name = ${name} and deleted_at is null`,
  );
  return rows[0]?.id;
}

/** Adds the customer (when missing) and a site of it (when it has none) straight to the database. */
async function ensureCustomerWithSite(workspaceId: string, customer: string, site: string) {
  const db = getMaintenanceDb();
  let customerId = await customerIdIn(workspaceId, customer);
  if (!customerId) {
    customerId = crypto.randomUUID();
    await db.execute(sql`insert into organization (id, workspace_id, name) values (${customerId}, ${workspaceId}, ${customer})`);
  }
  const { rows } = await db.execute<{ id: string }>(
    sql`select id from site where organization_id = ${customerId} and deleted_at is null limit 1`,
  );
  if (rows.length === 0) {
    await db.execute(
      sql`insert into site (id, workspace_id, organization_id, name) values (${crypto.randomUUID()}, ${workspaceId}, ${customerId}, ${site})`,
    );
    return true;
  }
  return false;
}

/**
 * The site a project written straight to the database gets (task 071: every project has one): the
 * customer's first live site, or a new "<customer> site" when it has none.
 */
export async function siteOfCustomer(workspaceId: string, organizationId: string, customer: string) {
  const db = getMaintenanceDb();
  const { rows } = await db.execute<{ id: string }>(
    sql`select id from site where organization_id = ${organizationId} and deleted_at is null order by created_at limit 1`,
  );
  if (rows[0]) return rows[0].id;
  const id = crypto.randomUUID();
  await db.execute(
    sql`insert into site (id, workspace_id, organization_id, name) values (${id}, ${workspaceId}, ${organizationId}, ${`${customer} site`})`,
  );
  return id;
}

/** A new customer `customer` with the site "<customer> site", written straight to the database. */
export async function insertCustomerWithSite(workspaceId: string, customer: string) {
  const organizationId = crypto.randomUUID();
  await getMaintenanceDb().execute(
    sql`insert into organization (id, workspace_id, name) values (${organizationId}, ${workspaceId}, ${customer})`,
  );
  return { organizationId, siteId: await siteOfCustomer(workspaceId, organizationId, customer) };
}

const siteSelect = (page: Page) => page.locator('form select[name="siteId"]');

/** The project form on `page` (new, edit or copy), found by its name field. */
export function projectForm(page: Page) {
  return page.locator("form").filter({ has: page.locator('input[name="name"]') });
}

/** Chooses the site whose option is `site`, or `site (Sub-company)` on a parent's list. */
export async function chooseSite(page: Page, site: string) {
  const select = siteSelect(page);
  const options = await select.locator("option").allInnerTexts();
  const label = options.find((o) => o === site || o.startsWith(`${site} (`));
  expect(label, `no site "${site}" in ${options.join(", ")}`).toBeDefined();
  await select.selectOption({ label: label! });
}

/**
 * On a project form, chooses `customer` (or the everyday customer) and `site` (or the customer's first
 * site, adding one when it has none). Keeps what was typed in the name: the page reloads only before
 * anything is filled in, so call it first.
 */
export async function chooseCustomerAndSite(page: Page, customer?: string, site?: string) {
  const name = customer ?? EVERYDAY_CUSTOMER;
  if (!site && (await ensureCustomerWithSite(await formWorkspaceId(page), name, customer ? `${customer} site` : EVERYDAY_SITE))) {
    await page.reload();
  }
  await page.locator('form select[name="customerId"]').selectOption({ label: name });
  if (site) {
    await chooseSite(page, site);
  } else {
    const select = siteSelect(page);
    const first = (await select.locator("option").allInnerTexts())[1];
    expect(first, `no site of "${name}"`).toBeDefined();
    await select.selectOption({ label: first! });
  }
}

/** Creates a project through the form; ends on its page. */
export async function createProject(page: Page, name: string, customer?: string, site?: string) {
  await page.goto("/dashboard/projects/new");
  await chooseCustomerAndSite(page, customer, site);
  const form = projectForm(page);
  await form.locator('input[name="name"]').fill(name);
  await form.locator('button[type="submit"]').click();
  await expect(page).toHaveURL(/\/dashboard\/projects\/[^/]+$/);
  await expect(page.getByRole("heading", { name, level: 1 })).toBeVisible();
}
