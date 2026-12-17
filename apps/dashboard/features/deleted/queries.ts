import { and, eq, getDb, isNotNull, schema, withAccess } from "@repo/db";
import type { Locale } from "@repo/i18n";

import { hasWorkspaceRole } from "@/features/access/predicates";
import { REPORT_KIND } from "@/features/attachments/attachment-limits";
import { visitName, type VisitsText } from "@/features/visits/visit-name";

import type { DeletedKind } from "./deleted-kind";
import { noteName } from "./note-name";

/** One row of the Deleted page: what it is, where it was (a task's project; a contact's, note's or site's customer; a site contact's site), who deleted it and when. */
export type DeletedItem = {
  kind: DeletedKind;
  id: string;
  name: string;
  where: string | null;
  deletedAt: Date;
  deletedByName: string | null;
};

const deletedBy = { deletedByName: schema.user.name };

/**
 * The workspace's items that were deleted themselves (not the tasks hidden with a deleted project, or the
 * contacts and notes of a deleted customer), newest deletion first. Admins and auditors only: for anyone
 * else, the list is empty. A visit without notes is named "Visit on <date>" in `locale` through `visitsText`.
 */
export async function listDeleted(userId: string, workspaceId: string, locale: Locale, visitsText: VisitsText): Promise<DeletedItem[]> {
  const seesDeleted = (workspace: Parameters<typeof hasWorkspaceRole>[1]) => hasWorkspaceRole(userId, workspace, ["admin", "auditor"]);
  const { project, task, organization, organizationContact: contact, organizationNote: note, partner, site, siteContact, siteVisit: visit, attachment, user } = schema;

  return withAccess(userId, async () => {
    const db = getDb();
    // One after another: they share the transaction's connection.
    const projects = await db
      .select({ id: project.id, name: project.name, deletedAt: project.deletedAt, ...deletedBy })
      .from(project)
      .leftJoin(user, eq(user.id, project.deletedBy))
      .where(and(eq(project.workspaceId, workspaceId), isNotNull(project.deletedAt), seesDeleted(project.workspaceId)));
    const tasks = await db
      .select({ id: task.id, name: task.title, where: project.name, deletedAt: task.deletedAt, ...deletedBy })
      .from(task)
      .innerJoin(project, eq(project.id, task.projectId))
      .leftJoin(user, eq(user.id, task.deletedBy))
      .where(and(eq(project.workspaceId, workspaceId), isNotNull(task.deletedAt), seesDeleted(project.workspaceId)));
    const customers = await db
      .select({ id: organization.id, name: organization.name, deletedAt: organization.deletedAt, ...deletedBy })
      .from(organization)
      .leftJoin(user, eq(user.id, organization.deletedBy))
      .where(
        and(
          eq(organization.workspaceId, workspaceId),
          eq(organization.kind, "customer"),
          isNotNull(organization.deletedAt),
          seesDeleted(organization.workspaceId),
        ),
      );
    const contacts = await db
      .select({ id: contact.id, name: contact.name, where: organization.name, deletedAt: contact.deletedAt, ...deletedBy })
      .from(contact)
      .innerJoin(organization, eq(organization.id, contact.organizationId))
      .leftJoin(user, eq(user.id, contact.deletedBy))
      .where(and(eq(organization.workspaceId, workspaceId), isNotNull(contact.deletedAt), seesDeleted(organization.workspaceId)));
    const notes = await db
      .select({ id: note.id, body: note.body, where: organization.name, deletedAt: note.deletedAt, ...deletedBy })
      .from(note)
      .innerJoin(organization, eq(organization.id, note.organizationId))
      .leftJoin(user, eq(user.id, note.deletedBy))
      .where(and(eq(organization.workspaceId, workspaceId), isNotNull(note.deletedAt), seesDeleted(organization.workspaceId)));
    const partners = await db
      .select({ id: partner.id, name: partner.name, deletedAt: partner.deletedAt, ...deletedBy })
      .from(partner)
      .leftJoin(user, eq(user.id, partner.deletedBy))
      .where(and(eq(partner.workspaceId, workspaceId), isNotNull(partner.deletedAt), seesDeleted(partner.workspaceId)));

    // Sites (task 054): where = their customer; a site contact's where = its site.
    const sites = await db
      .select({ id: site.id, name: site.name, where: organization.name, deletedAt: site.deletedAt, ...deletedBy })
      .from(site)
      .innerJoin(organization, eq(organization.id, site.organizationId))
      .leftJoin(user, eq(user.id, site.deletedBy))
      .where(and(eq(site.workspaceId, workspaceId), isNotNull(site.deletedAt), seesDeleted(site.workspaceId)));
    const siteContacts = await db
      .select({ id: siteContact.id, name: siteContact.name, where: site.name, deletedAt: siteContact.deletedAt, ...deletedBy })
      .from(siteContact)
      .innerJoin(site, eq(site.id, siteContact.siteId))
      .leftJoin(user, eq(user.id, siteContact.deletedBy))
      .where(and(eq(site.workspaceId, workspaceId), isNotNull(siteContact.deletedAt), seesDeleted(site.workspaceId)));

    // Visits (task 058): where = their project; named by their notes, or their date without notes.
    const visits = await db
      .select({ id: visit.id, notes: visit.notes, visitedOn: visit.visitedOn, where: project.name, deletedAt: visit.deletedAt, ...deletedBy })
      .from(visit)
      .innerJoin(project, eq(project.id, visit.projectId))
      .leftJoin(user, eq(user.id, visit.deletedBy))
      .where(and(eq(project.workspaceId, workspaceId), isNotNull(visit.deletedAt), seesDeleted(project.workspaceId)));

    // Photos and files (task 059) and reports (task 064): where = their project, named by their file name.
    const attachments = await db
      .select({ id: attachment.id, kind: attachment.kind, name: attachment.fileName, where: project.name, deletedAt: attachment.deletedAt, ...deletedBy })
      .from(attachment)
      .innerJoin(project, eq(project.id, attachment.projectId))
      .leftJoin(user, eq(user.id, attachment.deletedBy))
      .where(and(eq(project.workspaceId, workspaceId), isNotNull(attachment.deletedAt), seesDeleted(project.workspaceId)));

    const items: DeletedItem[] = [
      ...projects.map((r) => ({ kind: "project" as const, where: null, ...r })),
      ...tasks.map((r) => ({ kind: "task" as const, ...r })),
      ...customers.map((r) => ({ kind: "customer" as const, where: null, ...r })),
      ...contacts.map((r) => ({ kind: "contact" as const, ...r })),
      ...notes.map(({ body, ...r }) => ({ kind: "note" as const, name: noteName(body), ...r })),
      ...partners.map((r) => ({ kind: "partner" as const, where: null, ...r })),
      ...sites.map((r) => ({ kind: "site" as const, ...r })),
      ...siteContacts.map((r) => ({ kind: "site_contact" as const, ...r })),
      ...attachments.map(({ kind, ...r }) => ({ kind: kind === REPORT_KIND ? ("report" as const) : ("attachment" as const), ...r })),
      ...visits.map(({ notes, visitedOn, ...r }) => ({ kind: "visit" as const, name: visitName(notes, visitedOn, locale, visitsText), ...r })),
    ].map((item) => ({ ...item, deletedAt: item.deletedAt! }));
    return items.sort((a, b) => b.deletedAt.getTime() - a.deletedAt.getTime() || a.name.localeCompare(b.name));
  });
}
