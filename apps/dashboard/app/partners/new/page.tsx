import { Card, CardContent, CardHeader, CardTitle } from "@repo/ui/card";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getTranslations } from "next-intl/server";

import { canChangeCustomers } from "@/features/access/scope";
import { ClientMessages } from "@/features/language/client-messages";
import { AppFrame } from "@/features/layout/app-frame";
import { pageTitle } from "@/features/layout/page-title";
import { PartnerForm } from "@/features/partners/partner-form";
import { requireWorkspace } from "@/features/workspaces/require-workspace";

export const dynamic = "force-dynamic";

export async function generateMetadata(): Promise<Metadata> {
  return pageTitle("newPartner");
}

export default async function NewPartnerPage() {
  const { session, workspace } = await requireWorkspace("/partners/new");
  // Admins only, like customers.
  if (!canChangeCustomers(workspace.role)) {
    notFound();
  }
  const t = await getTranslations("partnerForm");

  return (
    <AppFrame email={session.user.email} name={session.user.name} role={workspace.role} workspaceName={workspace.name} className="max-w-3xl p-6">
      <Card>
        <CardHeader>
          <CardTitle>{t("newHeading")}</CardTitle>
        </CardHeader>
        <CardContent>
          <ClientMessages namespaces={["partnerForm"]}>
            <PartnerForm workspaceId={workspace.id} />
          </ClientMessages>
        </CardContent>
      </Card>
    </AppFrame>
  );
}
