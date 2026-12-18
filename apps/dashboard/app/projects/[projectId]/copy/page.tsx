import { Card, CardContent, CardHeader, CardTitle } from "@repo/ui/card";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getTranslations } from "next-intl/server";

import { workspaceAccess } from "@/features/access/require-change";
import { ClientMessages } from "@/features/language/client-messages";
import { recordTitle } from "@/features/layout/page-title";
import { listCustomerNames } from "@/features/organizations/customer-names";
import { listPartners } from "@/features/partners/queries";
import { ProjectForm } from "@/features/projects/project-form";
import { INTERNAL_OWNER, projectOwnerValue } from "@/features/projects/project-owner";
import { getProjectForUser } from "@/features/projects/queries";
import { listSiteChoices } from "@/features/sites/site-choices";
import { requireWorkspace } from "@/features/workspaces/require-workspace";

export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: { params: Promise<{ projectId: string }> }): Promise<Metadata> {
  const { projectId } = await params;
  return recordTitle("copyProject", async (userId) => (await getProjectForUser(userId, projectId))?.name);
}

/**
 * Copy a project into a new one (rule 4a), for those who can change it: a partner's users into their own
 * partner, admins to any owner. Everyone else gets the same page as for a missing project.
 */
export default async function CopyProjectPage({ params }: { params: Promise<{ projectId: string }> }) {
  const { projectId } = await params;
  const { session } = await requireWorkspace(`/projects/${projectId}/copy`);
  const project = await getProjectForUser(session.user.id, projectId);
  // The role where the project is, which may not be the current workspace.
  const access = project?.canChange ? await workspaceAccess(session.user.id, project.workspaceId) : null;
  if (!project || !access || access.role === "auditor") {
    notFound();
  }

  const partnerId = access.role === "partner" ? access.partnerId : null;
  const [customers, sites, partners, t] = await Promise.all([
    listCustomerNames(session.user.id, project.workspaceId, partnerId),
    listSiteChoices(session.user.id, project.workspaceId, partnerId),
    access.role === "admin" ? listPartners(session.user.id, project.workspaceId) : null,
    getTranslations("projectForm"),
  ]);
  const owners = partners?.length
    ? [{ value: INTERNAL_OWNER, label: t("internalOwner") }, ...partners.map((p) => ({ value: p.id, label: p.name }))]
    : undefined;

  return (
    <main className="mx-auto flex min-h-screen max-w-lg items-center p-6">
      <Card className="w-full">
        <CardHeader>
          <CardTitle>{t("copyHeading")}</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <p className="text-sm text-muted-foreground">
            {t("copyNote")}
          </p>
          {/* Only the fields the form uses cross to the client (copied_from_id may name a project the viewer
              can't see). */}
          <ClientMessages namespaces={["projectForm"]}>
            <ProjectForm
              copyOf={{ id: project.id, name: project.name, organizationId: project.organizationId, siteId: project.siteId }}
              workspaceId={project.workspaceId}
              customers={customers}
              sites={sites}
              owners={owners}
              defaultOwner={projectOwnerValue(project.partnerId)}
              customerRequired={partnerId !== null}
              canAddSite={access.role === "admin"}
            />
          </ClientMessages>
        </CardContent>
      </Card>
    </main>
  );
}
