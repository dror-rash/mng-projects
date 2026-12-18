import { Button } from "@repo/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@repo/ui/card";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { getTranslations } from "next-intl/server";

import { ClientMessages } from "@/features/language/client-messages";
import { pageLocale } from "@/features/language/page-locale";
import { pageTitle } from "@/features/layout/page-title";
import { getProjectForUser } from "@/features/projects/queries";
import { createReadingAction } from "@/features/readings/actions";
import { getOpenForm, listOpenForms } from "@/features/readings/queries";
import { ReadingForm } from "@/features/readings/reading-form";
import { formatDueDate } from "@/features/tasks/due-dates";
import { getProjectVisit } from "@/features/visits/queries";
import { requireWorkspace } from "@/features/workspaces/require-workspace";

export const dynamic = "force-dynamic";

type Params = Promise<{ projectId: string; visitId: string }>;
type SearchParams = Promise<{ form?: string | string[] }>;

export async function generateMetadata(): Promise<Metadata> {
  return pageTitle("newReading");
}

/**
 * Add a reading on a visit (task 061), for whoever can work on the project; anyone else gets "Visit not found".
 * Lists the workspace's published forms as links (`?form=<id>`); with `?form=` naming one, its fields. An
 * unknown, draft, archived or another workspace's `?form=` shows the list again. Forms link only here, never
 * to `/forms` (closed to workers and partners).
 */
export default async function NewReadingPage({ params, searchParams }: { params: Params; searchParams: SearchParams }) {
  const { projectId, visitId } = await params;
  const { form: formParam } = await searchParams;
  const path = `/projects/${projectId}/visits/${visitId}/readings/new`;
  const { session } = await requireWorkspace(path);
  const project = await getProjectForUser(session.user.id, projectId);
  const visit = project?.canWork ? await getProjectVisit(session.user.id, project.id, visitId) : null;
  if (!project?.canWork || !visit) {
    notFound();
  }
  const formId = typeof formParam === "string" ? formParam : "";
  const chosen = formId ? await getOpenForm(session.user.id, project.workspaceId, formId) : null;
  const forms = chosen ? [] : await listOpenForms(session.user.id, project.workspaceId);
  const visitHref = `/projects/${project.id}/visits/${visit.id}`;
  const [locale, t] = await Promise.all([pageLocale(), getTranslations("readings")]);

  return (
    <main className="mx-auto flex min-h-screen max-w-lg items-center p-6">
      <Card className="w-full">
        <CardHeader>
          <CardTitle>
            <h1>{t("newHeading")}</h1>
          </CardTitle>
          <p className="text-sm text-muted-foreground">
            <bdi>{project.name}</bdi> ·{" "}
            {t.rich("visitOn", {
              date: formatDueDate(visit.visitedOn, locale),
              time: (chunks) => <time dateTime={visit.visitedOn}>{chunks}</time>,
            })}
          </p>
        </CardHeader>
        <CardContent className="space-y-4">
          {chosen ? (
            <>
              <div className="space-y-1">
                <h2 dir="auto" className="text-lg font-semibold">{chosen.name}</h2>
                {chosen.description && <p dir="auto" className="text-sm text-muted-foreground">{chosen.description}</p>}
              </div>
              <ClientMessages namespaces={["readingForm", "readings"]}>
                <ReadingForm
                  action={createReadingAction}
                  projectId={project.id}
                  visitId={visit.id}
                  versionId={chosen.versionId}
                  fields={chosen.fields}
                  cancelHref={visitHref}
                />
              </ClientMessages>
            </>
          ) : (
            <>
              {forms.length === 0 ? (
                <p className="text-sm text-muted-foreground">{t("noForms")}</p>
              ) : (
                <ul className="divide-y text-sm">
                  {forms.map((form) => (
                    <li key={form.id} className="space-y-1 py-2 first:pt-0">
                      <Link href={`${path}?form=${encodeURIComponent(form.id)}`} dir="auto" className="font-medium hover:underline">
                        {form.name}
                      </Link>
                      {form.description && <p dir="auto" className="text-muted-foreground">{form.description}</p>}
                    </li>
                  ))}
                </ul>
              )}
              <Button asChild variant="ghost">
                <Link href={visitHref}>{t("backToVisit")}</Link>
              </Button>
            </>
          )}
        </CardContent>
      </Card>
    </main>
  );
}
