import { Badge } from "@repo/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@repo/ui/card";
import type { Metadata } from "next";
import Link from "next/link";
import { getTranslations } from "next-intl/server";

import { pageLocale } from "@/features/language/page-locale";
import { AppFrame } from "@/features/layout/app-frame";
import { pageTitle } from "@/features/layout/page-title";
import { dueState, formatDueDate, todayUtc } from "@/features/tasks/due-dates";
import { byDueThenPriority } from "@/features/tasks/my-tasks";
import { listMyOpenTasks } from "@/features/tasks/queries";
import { priorityLabelKey } from "@/features/tasks/task-priority";
import { taskStatusLabelKey } from "@/features/tasks/task-status";
import { requireWorkspace } from "@/features/workspaces/require-workspace";

export const dynamic = "force-dynamic";

export async function generateMetadata(): Promise<Metadata> {
  return pageTitle("myTasks");
}

export default async function MyTasksPage() {
  const { session, workspace } = await requireWorkspace("/my-tasks");
  const tasks = (await listMyOpenTasks(session.user.id)).sort(byDueThenPriority);
  const today = todayUtc();
  const [locale, statusText, priorityText, text] = await Promise.all([
    pageLocale(),
    getTranslations("taskStatus"),
    getTranslations("taskPriority"),
    getTranslations("myTasks"),
  ]);

  return (
    <AppFrame email={session.user.email} name={session.user.name} role={workspace.role} workspaceName={workspace.name} className="max-w-4xl space-y-6 p-6">
      <h1 className="text-2xl font-bold tracking-tight">{text("heading")}</h1>

      <section aria-labelledby="my-tasks-heading">
        <Card>
          <CardHeader>
            <CardTitle id="my-tasks-heading" className="text-base">
              {text("heading")}
            </CardTitle>
          </CardHeader>
          <CardContent>
            {tasks.length === 0 ? (
              <p className="text-sm text-muted-foreground">{text("empty")}</p>
            ) : (
              <ul className="divide-y">
                {tasks.map((t) => (
                  <li key={t.id} className="flex flex-wrap items-start justify-between gap-3 py-3 first:pt-0">
                    <div className="space-y-0.5 text-sm">
                      <Link href={`/projects/${t.projectId}/tasks/${t.id}`} dir="auto" className="font-medium hover:underline">
                        {t.title}
                      </Link>
                      <div className="text-muted-foreground">
                        <bdi>{t.projectName}</bdi> · <bdi>{t.workspaceName}</bdi>
                      </div>
                    </div>
                    <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                      <Badge variant="outline">{statusText(taskStatusLabelKey(t.status))}</Badge>
                      <span>{priorityText("line", { priority: priorityText(priorityLabelKey(t.priority)) })}</span>
                      {t.dueDate && (
                        <span>
                          {text.rich("due", {
                            date: formatDueDate(t.dueDate, locale, "short", today),
                            time: (chunks) => <time dateTime={t.dueDate ?? undefined}>{chunks}</time>,
                          })}{" "}
                          {dueState(t.dueDate, t.status, today) === "overdue" && (
                            <span className="font-medium text-destructive">{text("overdue")}</span>
                          )}
                        </span>
                      )}
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>
      </section>
    </AppFrame>
  );
}
