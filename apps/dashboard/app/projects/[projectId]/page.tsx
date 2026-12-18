import { Badge } from "@repo/ui/badge";
import { Button } from "@repo/ui/button";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { cache } from "react";

import { currentSession } from "@/features/auth/require-session";
import { pageLocale } from "@/features/language/page-locale";
import { AppFrame } from "@/features/layout/app-frame";
import { recordWorkspace } from "@/features/layout/record-workspace";
import { firstParam } from "@/features/navigation/search-params";
import { getOrganizationForUser } from "@/features/organizations/queries";
import { setProjectLifecycleAction } from "@/features/projects/actions";
import { toggleChecklistItemAction } from "@/features/projects/checklist-actions";
import { listChecklistTicks } from "@/features/projects/checklist-queries";
import { nextStep } from "@/features/projects/next-step";
import { NextStepCard } from "@/features/projects/next-step-card";
import { isCanceled, projectLifecycleLabelKey } from "@/features/projects/project-lifecycle";
import { openProjectTab, parseProjectTab, PROJECT_TABS, projectTabPath } from "@/features/projects/project-tabs";
import { ProjectTabs } from "@/features/projects/project-tabs-nav";
import { getProjectForUser } from "@/features/projects/queries";
import { changeStageAction } from "@/features/projects/stage-actions";
import { StageBar } from "@/features/projects/stage-bar";
import { getStageChangedAt } from "@/features/projects/stage-history";
import { stageLabels } from "@/features/projects/stage-labels";
import { StageSince } from "@/features/projects/stage-since";
import { formatDueDate, todayUtc } from "@/features/tasks/due-dates";
import { requireWorkspace } from "@/features/workspaces/require-workspace";

import { LaterTab } from "./_tabs/later-tab";
import { OverviewTab } from "./_tabs/overview-tab";
import { ReportsTab } from "./_tabs/reports-tab";
import { WorkTab } from "./_tabs/work-tab";

export const dynamic = "force-dynamic";

/** The project as I may see it, read once per request for the title and the page. */
const projectFor = cache(getProjectForUser);

/** "Project: <name>" in the tab (task 133); without the project, the zone's default title (the page answers). */
export async function generateMetadata({ params }: { params: Promise<{ projectId: string }> }): Promise<Metadata> {
  const { projectId } = await params;
  const session = await currentSession();
  const project = session ? await projectFor(session.user.id, projectId) : null;
  if (!project) return {};
  const t = await getTranslations("meta");
  return { title: t("project", { name: project.name }) };
}

type SearchParams = Promise<Record<string, string | string[] | undefined>>;

export default async function ProjectPage({ params, searchParams }: { params: Promise<{ projectId: string }>; searchParams: SearchParams }) {
  const { projectId } = await params;
  // The tab in the address (task 122), kept through sign-in; any other value opens the stage's tab.
  const tabParam = parseProjectTab(firstParam((await searchParams).tab));
  const { session, workspace } = await requireWorkspace(projectTabPath(projectId, tabParam));
  const project = await projectFor(session.user.id, projectId);
  if (!project) {
    notFound();
  }

  // The customer is a link only for those who can open customer pages; partners see its name only. The
  // project it was copied from shows only to those who can see that one too (rule 4a).
  const [customerPage, copiedFrom, stageChangedAt, stages, ticks, tabText, locale, lifecycleText, t] = await Promise.all([
    project.customerName ? getOrganizationForUser(session.user.id, project.organizationId, "customer") : null,
    project.copiedFromId ? getProjectForUser(session.user.id, project.copiedFromId) : null,
    getStageChangedAt(session.user.id, project.id),
    stageLabels(),
    listChecklistTicks(session.user.id, project.id),
    getTranslations("projectTabs"),
    pageLocale(),
    getTranslations("projectLifecycle"),
    getTranslations("projectPage"),
  ]);
  // The stage's day (task 101): its latest change, or when the project was made if it has no history yet.
  const stageSince = todayUtc(stageChangedAt ?? project.createdAt);
  // The current stage's checklist and whose move it is (task 120, ADR-0014); a canceled project's too.
  const next = await nextStep(project.stage, ticks, locale);
  const canceled = isCanceled(project.lifecycle);
  // Only the open tab's sections are rendered, so only its queries run (task 122).
  const tab = openProjectTab(tabParam, project.stage);

  return (
    <AppFrame email={session.user.email} name={session.user.name} role={workspace.role} {...await recordWorkspace(session.user.id, workspace, project.workspaceId)} className="max-w-6xl space-y-8 p-6">
      <section className="flex flex-wrap items-start justify-between gap-4">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <h1 dir="auto" className="text-2xl font-bold tracking-tight">{project.name}</h1>
            {canceled && <Badge variant="outline">{lifecycleText(projectLifecycleLabelKey(project.lifecycle))}</Badge>}
          </div>
          {project.description && <p dir="auto" className="text-muted-foreground">{project.description}</p>}
          {/* Every project has a customer (task 071); its name shows to whoever may see it. */}
          {project.customerName && (
            <p className="text-sm text-muted-foreground">
              {t.rich("customer", {
                name: project.customerName,
                customer: (chunks) =>
                  customerPage ? (
                    <Link href={`/customers/${customerPage.id}`} dir="auto" className="font-medium text-foreground hover:underline">
                      {chunks}
                    </Link>
                  ) : (
                    <span dir="auto" className="font-medium text-foreground">{chunks}</span>
                  ),
              })}
            </p>
          )}
          {copiedFrom && (
            <p className="text-sm text-muted-foreground">
              {t.rich("copiedFrom", {
                name: copiedFrom.name,
                link: (chunks) => (
                  <Link href={`/projects/${copiedFrom.id}`} dir="auto" className="font-medium text-foreground hover:underline">
                    {chunks}
                  </Link>
                ),
              })}
            </p>
          )}
        </div>
        {project.canChange && (
          <div className="flex flex-wrap gap-2">
            <Button asChild variant="outline" size="sm">
              <Link href={`/projects/${project.id}/edit`}>{t("edit")}</Link>
            </Button>
            <Button asChild variant="outline" size="sm">
              <Link href={`/projects/${project.id}/copy`}>{t("copy")}</Link>
            </Button>
            {/* Cancel or reopen (rule 4b): the project and its tasks stay editable either way. */}
            <form action={setProjectLifecycleAction}>
              <input type="hidden" name="projectId" value={project.id} />
              <input type="hidden" name="lifecycle" value={canceled ? "active" : "canceled"} />
              <Button type="submit" variant="outline" size="sm">{canceled ? t("reopen") : t("cancel")}</Button>
            </form>
            <Button asChild variant="ghost" size="sm">
              <Link href={`/projects/${project.id}/delete`}>{t("delete")}</Link>
            </Button>
          </div>
        )}
      </section>

      {/* Where the job is (task 121): every stage a button for whoever can change the project. */}
      <StageBar
        projectId={project.id}
        stage={project.stage}
        phases={stages.phases}
        label={stages.barLabel}
        doneLabel={stages.doneLabel}
        action={project.canChange ? changeStageAction : undefined}
      />

      <NextStepCard
        projectId={project.id}
        tab={tab}
        {...next}
        stageLine={<StageSince line={stages.since(project.stage)} since={stageSince} sinceText={formatDueDate(stageSince, locale)} />}
        toggleAction={project.canChange ? toggleChecklistItemAction : undefined}
        moveAction={project.canChange ? changeStageAction : undefined}
      />

      <ProjectTabs
        projectId={project.id}
        open={tab}
        tabs={PROJECT_TABS.map((t) => ({ tab: t.tab, label: tabText(t.labelKey) }))}
        label={tabText("label")}
      />

      {tab === "overview" && <OverviewTab userId={session.user.id} project={project} />}
      {tab === "work" && <WorkTab userId={session.user.id} project={project} />}
      {tab === "reports" && <ReportsTab userId={session.user.id} project={project} />}
      {(tab === "sales" || tab === "billing") && <LaterTab tab={tab} />}
    </AppFrame>
  );
}
