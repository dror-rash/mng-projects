import { and, eq, getDb, isNull, schema } from "@repo/db";

import { requireAdmin, workspaceAccess } from "@/features/access/require-change";
import { type FormState, invalid } from "@/features/forms/form-state";
import { isCustomerChoice } from "@/features/organizations/customer-names";
import { isSiteChoice } from "@/features/sites/site-choices";
import type { requireWorkspaceForAction } from "@/features/workspaces/require-workspace";

import type { ProjectInput } from "./project-input";
import { parseProjectOwner, type ProjectOwner } from "./project-owner";

// The server checks shared by creating and copying a project (rule 4). Not in a `"use server"` file,
// whose exports would all become callable actions. Each runs inside the action's `withAccess`.

type Workspace = Awaited<ReturnType<typeof requireWorkspaceForAction>>["workspace"];

/** Whether `partnerId` is one of the workspace's partners (not deleted). */
async function isWorkspacePartner(workspaceId: string, partnerId: string) {
  const [partner] = await getDb()
    .select({ id: schema.partner.id })
    .from(schema.partner)
    .where(and(eq(schema.partner.id, partnerId), eq(schema.partner.workspaceId, workspaceId), isNull(schema.partner.deletedAt)));
  return partner !== undefined;
}

/**
 * The new project's owner from a form: a partner's users always get their own partner; admins choose
 * Internal or one of the workspace's partners with the Owner select (null: blank or not a partner of
 * the workspace). Anyone else gets the not-found refusal.
 */
export async function newProjectOwner(userId: string, workspace: Workspace, formData: FormData): Promise<ProjectOwner | null> {
  if (workspace.role === "partner" && workspace.partnerId) {
    return { visibility: "partner", partnerId: workspace.partnerId };
  }
  await requireAdmin(userId, workspace.id);
  const owner = parseProjectOwner(formData.get("owner"));
  if (owner?.visibility !== "partner") return owner;
  return (await isWorkspacePartner(workspace.id, owner.partnerId)) ? owner : null;
}

/**
 * Whether `userId` may create a project in the workspace owned by `partnerId` (null: internal): their own
 * partner for a partner's user, internal or any of the workspace's partners for an admin, never otherwise.
 */
export async function mayCreateFor(userId: string, workspaceId: string, partnerId: string | null): Promise<boolean> {
  const access = await workspaceAccess(userId, workspaceId);
  if (access?.role === "partner") return partnerId !== null && partnerId === access.partnerId;
  if (access?.role !== "admin") return false;
  return partnerId === null || (await isWorkspacePartner(workspaceId, partnerId));
}

/**
 * Whether a project owned by `partnerId` (null: internal) may have the customer `organizationId`: one of
 * the acting user's customer choices, and for a partner's project one of the partner's (rule 4).
 */
export async function customerAllowed(workspaceId: string, partnerId: string | null, organizationId: string) {
  return isCustomerChoice(workspaceId, partnerId, organizationId);
}

/** Whether `siteId` may be the site of a project of `organizationId` owned by `partnerId` (task 055). */
export async function siteAllowed(workspaceId: string, partnerId: string | null, organizationId: string, siteId: string) {
  return isSiteChoice(workspaceId, partnerId, organizationId, siteId);
}

/** A project's fields once its customer and site are checked: both set (task 071). */
export type CheckedProjectInput = ProjectInput & { organizationId: string; siteId: string };

/**
 * Checks a project's customer and site (task 055) and gives back the input with both set, or the form
 * error (a catalogue key, like `customerError`), in order: no customer, a customer the project may not have (`customerError`), no site, a site
 * that isn't one of the customer's choices (a tampered form: another customer's, another workspace's,
 * another partner's, made up).
 */
export async function checkCustomerAndSite(
  workspaceId: string,
  partnerId: string | null,
  input: ProjectInput,
  formData: FormData,
  customerError: string,
): Promise<{ ok: true; value: CheckedProjectInput } | { ok: false; state: FormState }> {
  const { organizationId, siteId } = input;
  if (!organizationId) {
    return { ok: false, state: invalid("projectForm.errors.chooseCustomer", formData, "customerId") };
  }
  if (!(await customerAllowed(workspaceId, partnerId, organizationId))) {
    return { ok: false, state: invalid(customerError, formData, "customerId") };
  }
  if (!siteId) {
    return { ok: false, state: invalid("projectForm.errors.chooseSite", formData, "siteId") };
  }
  if (!(await siteAllowed(workspaceId, partnerId, organizationId, siteId))) {
    return { ok: false, state: invalid("projectForm.errors.siteNotCustomers", formData, "siteId") };
  }
  return { ok: true, value: { ...input, organizationId, siteId } };
}
