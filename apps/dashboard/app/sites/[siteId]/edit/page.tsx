import { Card, CardContent, CardHeader, CardTitle } from "@repo/ui/card";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getTranslations } from "next-intl/server";

import { ClientMessages } from "@/features/language/client-messages";
import { AppFrame } from "@/features/layout/app-frame";
import { recordTitle } from "@/features/layout/page-title";
import { recordWorkspace } from "@/features/layout/record-workspace";
import { getSiteForUser } from "@/features/sites/queries";
import { SiteForm } from "@/features/sites/site-form";
import { requireWorkspace } from "@/features/workspaces/require-workspace";

export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: { params: Promise<{ siteId: string }> }): Promise<Metadata> {
  const { siteId } = await params;
  return recordTitle("editSite", async (userId) => (await getSiteForUser(userId, siteId))?.name);
}

export default async function EditSitePage({ params }: { params: Promise<{ siteId: string }> }) {
  const { siteId } = await params;
  const { session, workspace } = await requireWorkspace(`/sites/${siteId}/edit`);
  const site = await getSiteForUser(session.user.id, siteId);
  // Someone who can't change it gets the same page as for a missing site.
  if (!site?.canChange) {
    notFound();
  }
  const t = await getTranslations("siteForm");

  return (
    <AppFrame email={session.user.email} name={session.user.name} role={workspace.role} {...await recordWorkspace(session.user.id, workspace, site.workspaceId)} className="max-w-3xl p-6">
      <Card>
        <CardHeader>
          <CardTitle>{t("editHeading")}</CardTitle>
        </CardHeader>
        <CardContent>
          <ClientMessages namespaces={["siteForm"]}>
            <SiteForm customerId={site.organizationId} site={site} />
          </ClientMessages>
        </CardContent>
      </Card>
    </AppFrame>
  );
}
