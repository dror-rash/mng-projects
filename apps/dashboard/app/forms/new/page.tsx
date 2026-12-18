import { Card, CardContent, CardHeader, CardTitle } from "@repo/ui/card";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getTranslations } from "next-intl/server";

import { canBuildReadingForms } from "@/features/access/scope";
import { ClientMessages } from "@/features/language/client-messages";
import { AppFrame } from "@/features/layout/app-frame";
import { pageTitle } from "@/features/layout/page-title";
import { NewReadingFormForm } from "@/features/reading-forms/new-reading-form-form";
import { requireWorkspace } from "@/features/workspaces/require-workspace";

export const dynamic = "force-dynamic";

export async function generateMetadata(): Promise<Metadata> {
  return pageTitle("newReadingForm");
}

/** A new reading form in the current workspace (task 060): admins only. */
export default async function NewReadingFormPage() {
  const { session, workspace } = await requireWorkspace("/forms/new");
  if (!canBuildReadingForms(workspace.role)) {
    notFound();
  }
  const t = await getTranslations("readingForms");

  return (
    <AppFrame email={session.user.email} name={session.user.name} role={workspace.role} workspaceName={workspace.name} className="max-w-3xl p-6">
      <Card>
        <CardHeader>
          <CardTitle>{t("newHeading")}</CardTitle>
        </CardHeader>
        <CardContent>
          <ClientMessages namespaces={["readingForms"]}>
            <NewReadingFormForm workspaceId={workspace.id} />
          </ClientMessages>
        </CardContent>
      </Card>
    </AppFrame>
  );
}
