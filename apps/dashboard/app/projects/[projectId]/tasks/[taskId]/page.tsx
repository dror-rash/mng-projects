import { Button } from "@repo/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@repo/ui/card";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { getTranslations } from "next-intl/server";

import { ClientMessages } from "@/features/language/client-messages";
import { pageLocale } from "@/features/language/page-locale";
import { AppFrame } from "@/features/layout/app-frame";
import { recordTitle } from "@/features/layout/page-title";
import { recordWorkspace } from "@/features/layout/record-workspace";
import { listCustomerNames } from "@/features/organizations/customer-names";
import { getOrganizationForUser } from "@/features/organizations/queries";
import { projectTabPath } from "@/features/projects/project-tabs";
import { getProjectForUser } from "@/features/projects/queries";
import { deleteTaskFromPageAction } from "@/features/tasks/actions";
import { EditTaskForm } from "@/features/tasks/edit-task-form";
import { getProjectTask } from "@/features/tasks/queries";
import { dueState, formatDueDate, todayUtc } from "@/features/tasks/due-dates";
import { priorityLabelKey } from "@/features/tasks/task-priority";
import { taskStatusLabelKey } from "@/features/tasks/task-status";
import { listAssigneeOptions } from "@/features/workspaces/members";
import { requireWorkspace } from "@/features/workspaces/require-workspace";

export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: { params: Promise<{ projectId: string; taskId: string }> }): Promise<Metadata> {
  const { projectId, taskId } = await params;
  return recordTitle("task", async (userId) => {
    const project = await getProjectForUser(userId, projectId);
    return project ? (await getProjectTask(userId, project.id, taskId))?.title : null;
  });
}

export default async function TaskPage({ params }: { params: Promise<{ projectId: string; taskId: string }> }) {
  const { projectId, taskId } = await params;
  const { session, workspace } = await requireWorkspace(`/projects/${projectId}/tasks/${taskId}`);
  const project = await getProjectForUser(session.user.id, projectId);
  const task = project ? await getProjectTask(session.user.id, project.id, taskId) : null;
  if (!project || !task) {
    notFound();
  }

  // A partner's project offers only the partner's customers (rule 7a) and assignees (rule 7). The task's
  // customer is a link only for those who can open customer pages; partners see its name only.
  const [customers, members, customerPage, locale, statusText, priorityText, t] = await Promise.all([
    listCustomerNames(session.user.id, project.workspaceId, project.partnerId),
    listAssigneeOptions(session.user.id, project),
    task.organizationId && task.customerName ? getOrganizationForUser(session.user.id, task.organizationId, "customer") : null,
    pageLocale(),
    getTranslations("taskStatus"),
    getTranslations("taskPriority"),
    getTranslations("taskPage"),
  ]);
  // Only the fields the edit form uses cross to the client. A customer that isn't one of the choices (a
  // partner can't see it, rule 7a) goes as hidden, never its id; the form then leaves it as it is.
  const customerHidden = task.organizationId !== null && !customers.some((c) => c.id === task.organizationId);
  // Likewise an assignee who isn't one of the choices (an auditor, rule 7): kept on save, never sent.
  const assigneeHidden = task.assigneeId !== null && !members.some((m) => m.userId === task.assigneeId);
  const editableTask = {
    id: task.id,
    title: task.title,
    description: task.description,
    organizationId: customerHidden ? null : task.organizationId,
    customerHidden,
    priority: task.priority,
    dueDate: task.dueDate,
    assigneeId: assigneeHidden ? null : task.assigneeId,
    assigneeHidden,
  };

  return (
    <AppFrame email={session.user.email} name={session.user.name} role={workspace.role} {...await recordWorkspace(session.user.id, workspace, project.workspaceId)} className="max-w-3xl space-y-6 p-6">
      <nav aria-label={t("breadcrumb")} className="text-sm text-muted-foreground">
        <Link href={projectTabPath(project.id, "overview")} dir="auto" className="hover:underline">
          {project.name}
        </Link>
      </nav>

      <section className="space-y-2">
        <h1 dir="auto" className="text-2xl font-bold tracking-tight">{task.title}</h1>
        <div className="flex flex-wrap items-center gap-3 text-sm text-muted-foreground">
          <span className="inline-block rounded-full bg-secondary px-2.5 py-0.5 text-xs font-medium text-secondary-foreground">
            {statusText(taskStatusLabelKey(task.status))}
          </span>
          <span>{priorityText("line", { priority: priorityText(priorityLabelKey(task.priority)) })}</span>
          <span>{task.assigneeName ? t.rich("assignedTo", { name: task.assigneeName, bdi: (chunks) => <bdi>{chunks}</bdi> }) : t("unassigned")}</span>
          {task.dueDate ? (
            <span>
              {t.rich("due", { date: formatDueDate(task.dueDate, locale), time: (chunks) => <time dateTime={task.dueDate ?? undefined}>{chunks}</time> })}{" "}
              {dueState(task.dueDate, task.status, todayUtc()) === "overdue" && (
                <span className="ms-2 font-medium text-destructive">{t("overdue")}</span>
              )}
            </span>
          ) : (
            <span>{t("noDueDate")}</span>
          )}
          {task.customerName ? (
            <span>
              {t.rich("customer", {
                name: task.customerName,
                customer: (chunks) =>
                  customerPage ? (
                    <Link href={`/customers/${customerPage.id}`} dir="auto" className="font-medium text-foreground hover:underline">
                      {chunks}
                    </Link>
                  ) : (
                    <span dir="auto" className="font-medium text-foreground">{chunks}</span>
                  ),
              })}
            </span>
          ) : (
            <span>{t("noCustomer")}</span>
          )}
        </div>
        {task.description ? (
          <p dir="auto" className="whitespace-pre-wrap pt-2 text-muted-foreground">{task.description}</p>
        ) : (
          <p className="pt-2 text-sm text-muted-foreground">{t("noDescription")}</p>
        )}
      </section>

      {/* Workers on the crew edit tasks too, but only those who can change the project delete them (task 056). */}
      {project.canWork && (
        <Card>
          <CardHeader>
            <CardTitle className="text-base">{t("editHeading")}</CardTitle>
          </CardHeader>
          <CardContent>
            {/* Keyed on the last save, so the form starts from the saved values after each save
                (React resets a submitted form to its initial defaults otherwise). */}
            <ClientMessages namespaces={["taskForm", "taskPriority"]}>
              <EditTaskForm
                key={task.updatedAt.toISOString()}
                projectId={project.id}
                task={editableTask}
                customers={customers}
                members={members}
              />
            </ClientMessages>
          </CardContent>
        </Card>
      )}
      {project.canChange && (
        <form action={deleteTaskFromPageAction}>
          <input type="hidden" name="projectId" value={project.id} />
          <input type="hidden" name="taskId" value={task.id} />
          <Button type="submit" variant="outline">{t("delete")}</Button>
        </form>
      )}
    </AppFrame>
  );
}
