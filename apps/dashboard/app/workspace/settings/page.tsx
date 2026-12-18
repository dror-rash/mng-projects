import { Button } from "@repo/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@repo/ui/card";
import type { Metadata } from "next";
import Link from "next/link";
import { getTranslations } from "next-intl/server";

import { canSeeReadingForms } from "@/features/access/scope";
import { ClientMessages } from "@/features/language/client-messages";
import { AppFrame } from "@/features/layout/app-frame";
import { pageTitle } from "@/features/layout/page-title";
import { DeleteWorkspaceForm } from "@/features/workspaces/delete-workspace-form";
import { RenameWorkspaceForm } from "@/features/workspaces/rename-workspace-form";
import { requireWorkspace } from "@/features/workspaces/require-workspace";

export const dynamic = "force-dynamic";

export async function generateMetadata(): Promise<Metadata> {
  return pageTitle("workspaceSettings");
}

/** Rename or delete the current workspace. Admins only; the actions check that again (ADR-0005). */
export default async function WorkspaceSettingsPage() {
  const { session, workspace } = await requireWorkspace("/workspace/settings");
  const t = await getTranslations("workspaceSettings");

  return (
    <AppFrame email={session.user.email} name={session.user.name} role={workspace.role} workspaceName={workspace.name} className="max-w-3xl space-y-6 p-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-bold tracking-tight">{t("heading")}</h1>
        <div className="flex flex-wrap gap-2">
          <Button asChild variant="ghost" size="sm">
            <Link href="/workspace">{t("membersAndInvites")}</Link>
          </Button>
          {canSeeReadingForms(workspace.role) && (
            <Button asChild variant="ghost" size="sm">
              <Link href="/forms">{t("readingForms")}</Link>
            </Button>
          )}
        </div>
      </div>

      {workspace.role !== "admin" ? (
        <p className="text-sm text-muted-foreground">{t("adminsOnly")}</p>
      ) : (
        <ClientMessages namespaces={["workspaceForm", "workspaceSettings"]}>
          <section aria-labelledby="rename-heading">
            <Card>
              <CardHeader>
                <CardTitle id="rename-heading" className="text-base">{t("nameHeading")}</CardTitle>
              </CardHeader>
              <CardContent>
                <RenameWorkspaceForm key={workspace.name} workspaceId={workspace.id} name={workspace.name} />
              </CardContent>
            </Card>
          </section>

          <section aria-labelledby="delete-heading">
            <Card className="border-destructive/40">
              <CardHeader>
                <CardTitle id="delete-heading" className="text-base">{t("deleteHeading")}</CardTitle>
              </CardHeader>
              <CardContent className="space-y-3">
                <p className="text-sm text-muted-foreground">
                  {t("deleteExplain")}
                </p>
                <DeleteWorkspaceForm workspaceId={workspace.id} name={workspace.name} />
              </CardContent>
            </Card>
          </section>
        </ClientMessages>
      )}
    </AppFrame>
  );
}
