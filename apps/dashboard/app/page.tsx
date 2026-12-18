import { formatNumber } from "@repo/i18n";
import { Button } from "@repo/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@repo/ui/card";
import { StackedBar } from "@repo/ui/stacked-bar";
import type { Metadata } from "next";
import Link from "next/link";
import { getTranslations } from "next-intl/server";

import { canSeeCustomers } from "@/features/access/scope";
import { pageLocale } from "@/features/language/page-locale";
import { AppFrame } from "@/features/layout/app-frame";
import { listChecklistTicksForProjects } from "@/features/projects/checklist-queries";
import { needsActionSection } from "@/features/projects/needs-action-data";
import { NeedsActionSection } from "@/features/projects/needs-action-section";
import { openProjects } from "@/features/projects/needs-action";
import { isCanceled } from "@/features/projects/project-lifecycle";
import { ProjectList } from "@/features/projects/project-list";
import { listProjects } from "@/features/projects/queries";
import { listStageChangedAt } from "@/features/projects/stage-history";
import { todayUtc } from "@/features/tasks/due-dates";
import { overviewWindow, summarizeOverview } from "@/features/tasks/overview";
import { summarizeProjectStatusCounts } from "@/features/tasks/progress";
import { countTasksByProjectAndStatus, countWorkspaceOverview } from "@/features/tasks/queries";
import { requireWorkspace } from "@/features/workspaces/require-workspace";

export const dynamic = "force-dynamic";

export async function generateMetadata(): Promise<Metadata> {
  // The root layout's title template doesn't reach a page in the layout's own segment (Next): apply it here.
  const [t, meta] = await Promise.all([getTranslations("overview"), getTranslations("meta")]);
  return { title: { absolute: meta("template").replace("%s", t("overview")) } };
}

const RECENT_PROJECTS = 5;

export default async function DashboardPage() {
  const { session, workspace } = await requireWorkspace("/");
  const [allProjects, overviewCounts, projectCounts, locale, statusText, t] = await Promise.all([
    listProjects(session.user.id, workspace.id),
    countWorkspaceOverview(session.user.id, workspace.id, overviewWindow(new Date())),
    countTasksByProjectAndStatus(session.user.id, workspace.id),
    pageLocale(),
    getTranslations("taskStatus"),
    getTranslations("overview"),
  ]);
  const projectCount = allProjects.length;
  const recentProjects = allProjects.slice(0, RECENT_PROJECTS);
  // Needs action (task 124): the current stage's ticks of the projects not canceled (canceled ones never need
  // action, so their ticks aren't read), then the stage changes of those that can still need action only
  // (`openProjects` also drops finished jobs, which pile up over time).
  const active = allProjects.filter((p) => !isCanceled(p.lifecycle));
  const ticks = await listChecklistTicksForProjects(session.user.id, workspace.id, active.map((p) => p.id));
  const open = openProjects(active, ticks);
  const changedAt = await listStageChangedAt(session.user.id, workspace.id, open.map((p) => p.id));
  const needsAction = await needsActionSection(open, ticks, changedAt, todayUtc());
  const { summary: overall, overdue, dueSoon, thisWeek, byStatus } = summarizeOverview(overviewCounts);

  // Counts in the page's language (task 136), in sentences from the `overview` messages (task 098).
  const n = (value: number) => formatNumber(value, locale);
  const stats = [
    { id: "total-projects", label: t("stats.totalProjects"), value: n(projectCount), hint: t("stats.totalProjectsHint") },
    { id: "open-tasks", label: t("stats.openTasks"), value: n(overall.open), hint: t("stats.openTasksHint") },
    {
      id: "completion-rate",
      label: t("stats.completionRate"),
      value: t("stats.percent", { value: n(overall.completionRate) }),
      hint: t("stats.completionRateHint", { done: n(overall.done), total: n(overall.total) }),
    },
    { id: "overdue", label: t("stats.overdue"), value: n(overdue), hint: t("stats.overdueHint") },
    { id: "due-this-week", label: t("stats.dueThisWeek"), value: n(dueSoon), hint: t("stats.dueThisWeekHint") },
  ];
  const weekStats = [
    { id: "created-this-week", label: t("week.created"), value: n(thisWeek.created), hint: t("week.createdHint") },
    { id: "completed-this-week", label: t("week.completed"), value: n(thisWeek.completed), hint: t("week.completedHint") },
  ];

  return (
    <AppFrame email={session.user.email} name={session.user.name} role={workspace.role} workspaceName={workspace.name} className="max-w-6xl space-y-8 p-6">
      <h1 className="text-2xl font-bold tracking-tight">{t("heading")}</h1>

      <NeedsActionSection groups={needsAction.groups} text={needsAction.text} linkCustomers={canSeeCustomers(workspace.role)} />

      <section className="space-y-4">
        <h2 className="text-xl font-semibold tracking-tight">{t("overview")}</h2>
        {/* Five tiles: on two-column screens the last one spans the row instead of sitting alone. */}
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5 sm:[&>*:last-child]:col-span-2 lg:[&>*:last-child]:col-span-1">
          {stats.map((stat) => (
            <Card key={stat.id} role="group" aria-labelledby={`stat-${stat.id}`}>
              <CardHeader className="pb-2">
                <CardDescription id={`stat-${stat.id}`}>{stat.label}</CardDescription>
                <CardTitle className="text-3xl tabular-nums">{stat.value}</CardTitle>
              </CardHeader>
              <CardContent>
                <p className="text-xs text-muted-foreground">{stat.hint}</p>
              </CardContent>
            </Card>
          ))}
        </div>

        <div className="grid gap-4 md:grid-cols-3">
          <Card className="md:col-span-2">
            <CardHeader className="pb-2">
              <CardTitle className="text-base">{t("tasksByStatus")}</CardTitle>
            </CardHeader>
            <CardContent>
              <StackedBar
                label={t("tasksByStatus")}
                segments={byStatus.map(({ labelKey, ...segment }) => ({ ...segment, label: statusText(labelKey) }))}
                emptyText={t("noTasksYet")}
              />
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="text-base">{t("week.heading")}</CardTitle>
            </CardHeader>
            <CardContent className="grid grid-cols-2 gap-4">
              {weekStats.map((stat) => (
                <div key={stat.id} role="group" aria-labelledby={`stat-${stat.id}`} className="space-y-1">
                  <p id={`stat-${stat.id}`} className="text-sm text-muted-foreground">
                    {stat.label}{" "}
                    <span className="sr-only">{t("week.srSuffix")}</span>
                  </p>
                  <p className="text-2xl font-semibold tabular-nums">{stat.value}</p>
                  <p className="text-xs text-muted-foreground">{stat.hint}</p>
                </div>
              ))}
            </CardContent>
          </Card>
        </div>
      </section>

      <section aria-labelledby="recent-projects" className="space-y-4">
        <div className="flex items-center justify-between">
          <h2 id="recent-projects" className="text-xl font-semibold tracking-tight">{t("recentlyStarted")}</h2>
          <Button asChild variant="outline" size="sm">
            <Link href="/projects">{t("viewAllProjects")}</Link>
          </Button>
        </div>
        {recentProjects.length === 0 ? (
          <Card className="border-dashed p-8 text-center text-muted-foreground">
            {t.rich("noProjects", { link: (chunks) => <Link href="/projects" className="underline">{chunks}</Link> })}
          </Card>
        ) : (
          <ProjectList
            projects={recentProjects}
            progress={summarizeProjectStatusCounts(projectCounts)}
            linkCustomers={canSeeCustomers(workspace.role)}
            locale={locale}
          />
        )}
      </section>
    </AppFrame>
  );
}
