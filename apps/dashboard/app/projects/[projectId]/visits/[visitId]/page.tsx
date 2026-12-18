import { Button } from "@repo/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@repo/ui/card";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { getTranslations } from "next-intl/server";

import { currentSession } from "@/features/auth/require-session";
import { deleteAttachmentAction } from "@/features/attachments/actions";
import { AttachmentUploader } from "@/features/attachments/attachment-uploader";
import { AttachmentsSection } from "@/features/attachments/attachments-section";
import { listVisitAttachments } from "@/features/attachments/queries";
import { ClientMessages } from "@/features/language/client-messages";
import { pageLocale } from "@/features/language/page-locale";
import { AppFrame } from "@/features/layout/app-frame";
import { pageTitle } from "@/features/layout/page-title";
import { recordWorkspace } from "@/features/layout/record-workspace";
import { projectTabPath } from "@/features/projects/project-tabs";
import { getProjectForUser } from "@/features/projects/queries";
import { listVisitReadings } from "@/features/readings/queries";
import { ReadingsSection } from "@/features/readings/readings-section";
import { getSiteForUser } from "@/features/sites/queries";
import { formatDueDate } from "@/features/tasks/due-dates";
import { deleteVisitAction } from "@/features/visits/actions";
import { getProjectVisit } from "@/features/visits/queries";
import { requireWorkspace } from "@/features/workspaces/require-workspace";

export const dynamic = "force-dynamic";

/**
 * A visit (task 058): the day, the site, who recorded it, who was there and the notes. Its author and
 * admins edit and delete it. A made-up visit, another project's, or one the user can't see: "Visit not found".
 */

/** "Visit on <day>" in the tab (task 133), the day in the page's language; nothing for a visit I can't see. */
export async function generateMetadata({ params }: { params: Promise<{ projectId: string; visitId: string }> }): Promise<Metadata> {
  const { projectId, visitId } = await params;
  const session = await currentSession();
  if (!session) return {};
  const project = await getProjectForUser(session.user.id, projectId);
  const visit = project ? await getProjectVisit(session.user.id, project.id, visitId) : null;
  if (!visit) return {};
  return pageTitle("visit", { values: { date: formatDueDate(visit.visitedOn, await pageLocale()) } });
}

export default async function VisitPage({ params }: { params: Promise<{ projectId: string; visitId: string }> }) {
  const { projectId, visitId } = await params;
  const { session, workspace } = await requireWorkspace(`/projects/${projectId}/visits/${visitId}`);
  const project = await getProjectForUser(session.user.id, projectId);
  const visit = project ? await getProjectVisit(session.user.id, project.id, visitId) : null;
  if (!project || !visit) {
    notFound();
  }
  const [site, attachments, readings, locale, t] = await Promise.all([
    getSiteForUser(session.user.id, project.siteId),
    listVisitAttachments(session.user.id, project.id, visit.id),
    listVisitReadings(session.user.id, visit.id),
    pageLocale(),
    getTranslations("visits"),
  ]);

  return (
    <AppFrame email={session.user.email} name={session.user.name} role={workspace.role} {...await recordWorkspace(session.user.id, workspace, project.workspaceId)} className="max-w-3xl space-y-6 p-6">
      <nav aria-label={t("breadcrumb")} className="text-sm text-muted-foreground">
        <Link href={projectTabPath(project.id, "work")} dir="auto" className="hover:underline">{project.name}</Link>
      </nav>

      <section className="flex flex-wrap items-start justify-between gap-4">
        <div className="space-y-1">
          <h1 className="text-2xl font-bold tracking-tight">
            {t.rich("visitOnTime", {
              date: formatDueDate(visit.visitedOn, locale),
              time: (chunks) => <time dateTime={visit.visitedOn}>{chunks}</time>,
            })}
          </h1>
          <p className="text-sm text-muted-foreground">
            {site
              ? t.rich("at", {
                  name: site.name,
                  site: (chunks) => (
                    <Link href={`/sites/${site.id}`} dir="auto" className="font-medium text-foreground hover:underline">{chunks}</Link>
                  ),
                })
              : t("noSite")}
            {visit.authorName && <> · {t.rich("recordedBy", { name: visit.authorName, bdi: (chunks) => <bdi>{chunks}</bdi> })}</>}
          </p>
        </div>
        {visit.canChange && (
          <div className="flex gap-2">
            <Button asChild variant="outline" size="sm">
              <Link href={`/projects/${project.id}/visits/${visit.id}/edit`}>{t("edit")}</Link>
            </Button>
            <form action={deleteVisitAction}>
              <input type="hidden" name="projectId" value={project.id} />
              <input type="hidden" name="visitId" value={visit.id} />
              <Button type="submit" variant="ghost" size="sm">{t("delete")}</Button>
            </form>
          </div>
        )}
      </section>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">{t("whoWasThere")}</CardTitle>
        </CardHeader>
        <CardContent>
          {visit.members.length === 0 ? (
            <p className="text-sm text-muted-foreground">{t("noOneListed")}</p>
          ) : (
            <ul className="flex flex-wrap gap-x-4 gap-y-1 text-sm">
              {visit.members.map((m) => (
                <li key={m.userId} dir="auto">{m.name}</li>
              ))}
            </ul>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">{t("notes")}</CardTitle>
        </CardHeader>
        <CardContent>
          {visit.notes ? (
            <p dir="auto" className="whitespace-pre-wrap text-sm">{visit.notes}</p>
          ) : (
            <p className="text-sm text-muted-foreground">{t("noNotes")}</p>
          )}
        </CardContent>
      </Card>
      <ReadingsSection
        projectId={project.id}
        readings={readings}
        showVisitDates={false}
        locale={locale}
        addHref={project.canWork ? `/projects/${project.id}/visits/${visit.id}/readings/new` : undefined}
      />
      <AttachmentsSection
        projectId={project.id}
        items={attachments}
        showVisits={false}
        locale={locale}
        uploader={project.canWork ? <ClientMessages namespaces={["attachments"]}><AttachmentUploader visitId={visit.id} /></ClientMessages> : undefined}
        deleteAction={project.canWork ? deleteAttachmentAction : undefined}
      />
    </AppFrame>
  );
}
