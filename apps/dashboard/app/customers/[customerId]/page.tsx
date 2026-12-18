import { Badge } from "@repo/ui/badge";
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
import { ContactsSection } from "@/features/organizations/contacts/contacts-section";
import { listContacts } from "@/features/organizations/contacts/queries";
import { NotesSection } from "@/features/organizations/notes/notes-section";
import { listNotes } from "@/features/organizations/notes/queries";
import { organizationStatusLabelKey } from "@/features/organizations/organization-kinds";
import { getOrganizationForUser, listSubCompanies } from "@/features/organizations/queries";
import { SubCompaniesSection } from "@/features/organizations/sub-companies-section";
import { listCustomerSites } from "@/features/sites/queries";
import { SitesSection } from "@/features/sites/sites-section";
import { ProjectList } from "@/features/projects/project-list";
import { listCustomerProjects } from "@/features/projects/queries";
import { summarizeProjectStatusCounts } from "@/features/tasks/progress";
import { countTasksByProjectAndStatus, listCustomerOpenTasks } from "@/features/tasks/queries";
import { taskStatusLabelKey } from "@/features/tasks/task-status";
import { requireWorkspace } from "@/features/workspaces/require-workspace";

export const dynamic = "force-dynamic";

function Detail({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="space-y-1">
      <dt className="text-xs font-medium uppercase tracking-wide text-muted-foreground">{label}</dt>
      <dd className="text-sm">{children}</dd>
    </div>
  );
}

const missing = <span className="text-muted-foreground">—</span>;

export async function generateMetadata({ params }: { params: Promise<{ customerId: string }> }): Promise<Metadata> {
  const { customerId } = await params;
  return recordTitle("customer", async (userId) => (await getOrganizationForUser(userId, customerId, "customer"))?.name);
}

export default async function CustomerPage({ params }: { params: Promise<{ customerId: string }> }) {
  const { customerId } = await params;
  const { session, workspace } = await requireWorkspace(`/customers/${customerId}`);
  const customer = await getOrganizationForUser(session.user.id, customerId, "customer");
  if (!customer) {
    notFound();
  }
  // Starting a project for this customer: admins, like changing it (partners start their own with task 049).
  const canStartProjects = customer.canChange;
  const isTopLevel = customer.parentId === null;
  const [contacts, notes, projects, projectCounts, openTasks, subCompanies, sites, locale, t, statusText, taskStatusText] = await Promise.all([
    listContacts(session.user.id, customer.id),
    listNotes(session.user.id, customer.id),
    listCustomerProjects(session.user.id, customer.workspaceId, customer.id),
    countTasksByProjectAndStatus(session.user.id, customer.workspaceId),
    listCustomerOpenTasks(session.user.id, customer.workspaceId, customer.id),
    isTopLevel ? listSubCompanies(session.user.id, customer.workspaceId, customer.id) : Promise.resolve([]),
    listCustomerSites(session.user.id, customer.id),
    pageLocale(),
    getTranslations("customerPage"),
    getTranslations("organizationStatus"),
    getTranslations("taskStatus"),
  ]);

  return (
    <AppFrame email={session.user.email} name={session.user.name} role={workspace.role} {...await recordWorkspace(session.user.id, workspace, customer.workspaceId)} className="max-w-4xl space-y-6 p-6">
      <nav aria-label={t("breadcrumb")} className="text-sm text-muted-foreground">
        <Link href="/customers" className="hover:underline">{t("customers")}</Link>
      </nav>

      <section className="flex flex-wrap items-start justify-between gap-4">
        <div className="space-y-2">
          <h1 dir="auto" className="text-2xl font-bold tracking-tight">{customer.name}</h1>
          {customer.parentId && customer.parentName && (
            <p className="text-sm text-muted-foreground">
              {t.rich("partOf", {
                name: customer.parentName,
                link: (chunks) => (
                  <Link href={`/customers/${customer.parentId}`} dir="auto" className="font-medium text-foreground hover:underline">
                    {chunks}
                  </Link>
                ),
              })}
            </p>
          )}
          <div className="flex flex-wrap items-center gap-2">
            <Badge>{statusText(organizationStatusLabelKey(customer.status))}</Badge>
            {customer.tags.map((tag) => (
              <Badge key={tag} variant="outline" dir="auto">{tag}</Badge>
            ))}
          </div>
        </div>
        {customer.canChange && (
          <div className="flex gap-2">
            <Button asChild variant="outline" size="sm">
              <Link href={`/customers/${customer.id}/edit`}>{t("edit")}</Link>
            </Button>
            <Button asChild variant="ghost" size="sm">
              <Link href={`/customers/${customer.id}/delete`}>{t("delete")}</Link>
            </Button>
          </div>
        )}
      </section>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">{t("details")}</CardTitle>
        </CardHeader>
        <CardContent>
          <dl className="grid gap-4 sm:grid-cols-2">
            <Detail label={t("email")}>
              {customer.email ? <a href={`mailto:${customer.email}`} dir="auto" className="hover:underline">{customer.email}</a> : missing}
            </Detail>
            <Detail label={t("phone")}>
              {customer.phone ? <a href={`tel:${customer.phone.replace(/[^\d+]/g, "")}`} className="hover:underline">{customer.phone}</a> : missing}
            </Detail>
            <Detail label={t("website")}>
              {customer.website ? (
                <a href={customer.website} target="_blank" rel="noopener noreferrer" className="hover:underline">
                  {customer.website}
                </a>
              ) : missing}
            </Detail>
            <Detail label={t("companyId")}>{customer.companyId ? <bdi>{customer.companyId}</bdi> : missing}</Detail>
            <Detail label={t("address")}>
              {customer.address ? <span dir="auto" className="whitespace-pre-wrap">{customer.address}</span> : missing}
            </Detail>
          </dl>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">{t("about")}</CardTitle>
        </CardHeader>
        <CardContent>
          {customer.about ? (
            <p dir="auto" className="whitespace-pre-wrap text-sm">{customer.about}</p>
          ) : (
            <p className="text-sm text-muted-foreground">
              {customer.canChange ? t("nothingYetCanEdit") : t("nothingYet")}
            </p>
          )}
        </CardContent>
      </Card>

      {isTopLevel && <SubCompaniesSection parentId={customer.id} subCompanies={subCompanies} canAdd={customer.canChange} />}

      <SitesSection customerId={customer.id} sites={sites} canAdd={customer.canChange} />

      <section aria-labelledby="projects-heading" className="space-y-3">
        <div className="flex items-center justify-between gap-4">
          <h2 id="projects-heading" className="text-base font-semibold">{t("projects")}</h2>
          {canStartProjects && (
            <Button asChild variant="outline" size="sm">
              <Link href={`/projects/new?customer=${customer.id}`}>{t("newProject")}</Link>
            </Button>
          )}
        </div>
        {projects.length === 0 ? (
          <Card className="border-dashed p-6 text-center text-sm text-muted-foreground">
            {canStartProjects ? t("noProjectsCanStart") : t("noProjects")}
          </Card>
        ) : (
          <ProjectList projects={projects} progress={summarizeProjectStatusCounts(projectCounts)} showCustomer={subCompanies.length > 0} locale={locale} />
        )}
      </section>

      <section aria-labelledby="open-tasks-heading">
        <Card>
          <CardHeader>
            <CardTitle id="open-tasks-heading" className="text-base">{t("openTasks")}</CardTitle>
          </CardHeader>
          <CardContent>
            {openTasks.length === 0 ? (
              <p className="text-sm text-muted-foreground">{t("noOpenTasks")}</p>
            ) : (
              <ul className="divide-y">
                {openTasks.map((task) => (
                  <li key={task.id} className="flex flex-wrap items-center justify-between gap-2 py-2 first:pt-0 last:pb-0">
                    <Link href={`/projects/${task.projectId}/tasks/${task.id}`} dir="auto" className="text-sm font-medium hover:underline">
                      {task.title}
                    </Link>
                    <span className="flex items-center gap-2 text-xs text-muted-foreground">
                      <bdi>{task.projectName}</bdi>
                      <Badge variant="outline">
                        {taskStatusText(taskStatusLabelKey(task.status))}
                      </Badge>
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>
      </section>

      {/* The contact and note forms are client islands with their own messages (ADR-0011). */}
      <ClientMessages namespaces={["contacts", "contactForm", "noteForm"]}>
        <ContactsSection
          customerId={customer.id}
          contacts={contacts}
          primaryContactId={customer.primaryContactId}
          readOnly={!customer.canChange}
        />
        <NotesSection customerId={customer.id} notes={notes} readOnly={!customer.canChange} locale={locale} />
      </ClientMessages>
    </AppFrame>
  );
}
