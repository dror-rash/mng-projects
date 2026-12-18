import { Card, CardContent, CardHeader, CardTitle } from "@repo/ui/card";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { getTranslations } from "next-intl/server";

import { pageLocale } from "@/features/language/page-locale";
import { AppFrame } from "@/features/layout/app-frame";
import { recordTitle } from "@/features/layout/page-title";
import { recordWorkspace } from "@/features/layout/record-workspace";
import { projectTabPath } from "@/features/projects/project-tabs";
import { getProjectForUser } from "@/features/projects/queries";
import { getReading } from "@/features/readings/queries";
import { isFilledIn, readingValueShown } from "@/features/readings/reading-values";
import { formatDueDate } from "@/features/tasks/due-dates";
import { requireWorkspace } from "@/features/workspaces/require-workspace";

export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: { params: Promise<{ projectId: string; visitId: string; readingId: string }> }): Promise<Metadata> {
  const { projectId, visitId, readingId } = await params;
  return recordTitle("reading", async (userId) => {
    const project = await getProjectForUser(userId, projectId);
    return project ? (await getReading(userId, project.id, visitId, readingId))?.formName : null;
  });
}

/**
 * A reading (task 061): the form's name, the visit's day, who filled it in, and each field of the version it was
 * filled against with its value (also after the form is archived). Anything the user can't see, a deleted
 * visit's, or made up: "Reading not found". Read-only: readings are append-only for now.
 */
export default async function ReadingPage({ params }: { params: Promise<{ projectId: string; visitId: string; readingId: string }> }) {
  const { projectId, visitId, readingId } = await params;
  const { session, workspace } = await requireWorkspace(`/projects/${projectId}/visits/${visitId}/readings/${readingId}`);
  const project = await getProjectForUser(session.user.id, projectId);
  const reading = project ? await getReading(session.user.id, project.id, visitId, readingId) : null;
  if (!project || !reading) {
    notFound();
  }
  const visitHref = `/projects/${project.id}/visits/${visitId}`;
  const [locale, t] = await Promise.all([pageLocale(), getTranslations("readings")]);
  const visitOn = (
    <>
      {t.rich("visitOn", {
        date: formatDueDate(reading.visitedOn, locale),
        time: (chunks) => <time dateTime={reading.visitedOn}>{chunks}</time>,
      })}
    </>
  );

  return (
    <AppFrame email={session.user.email} name={session.user.name} role={workspace.role} {...await recordWorkspace(session.user.id, workspace, project.workspaceId)} className="max-w-3xl space-y-6 p-6">
      <nav aria-label={t("breadcrumb")} className="flex gap-2 text-sm text-muted-foreground">
        <Link href={projectTabPath(project.id, "work")} dir="auto" className="hover:underline">{project.name}</Link>
        <span aria-hidden>›</span>
        <Link href={visitHref} className="hover:underline">
          {visitOn}
        </Link>
      </nav>

      <section className="space-y-1">
        <h1 dir="auto" className="text-2xl font-bold tracking-tight">{reading.formName}</h1>
        <p className="text-sm text-muted-foreground">
          {visitOn}
          {reading.authorName && <> · {t.rich("filledInBy", { name: reading.authorName, bdi: (chunks) => <bdi>{chunks}</bdi> })}</>}
        </p>
      </section>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">{t("values")}</CardTitle>
        </CardHeader>
        <CardContent>
          <dl className="divide-y text-sm">
            {reading.fields.map((field) => {
              const value = reading.values[field.id];
              const shown = readingValueShown(field, value, locale);
              const text = "key" in shown ? t(shown.key) : shown.text;
              const empty = !isFilledIn(value);
              return (
                <div key={field.id} className="grid grid-cols-[minmax(0,1fr)_minmax(0,2fr)] gap-4 py-2 first:pt-0">
                  <dt dir="auto" className="font-medium">{field.label}</dt>
                  <dd dir="auto" className={empty ? "text-muted-foreground" : "whitespace-pre-wrap"}>{text}</dd>
                </div>
              );
            })}
          </dl>
        </CardContent>
      </Card>
    </AppFrame>
  );
}
