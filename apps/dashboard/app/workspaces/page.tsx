import { Badge } from "@repo/ui/badge";
import { Button } from "@repo/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@repo/ui/card";
import type { Metadata } from "next";
import Link from "next/link";
import { getTranslations } from "next-intl/server";

import { ClientMessages } from "@/features/language/client-messages";
import { AppFrame } from "@/features/layout/app-frame";
import { pageTitle } from "@/features/layout/page-title";
import { switchWorkspaceAction } from "@/features/workspaces/actions";
import { NewWorkspaceForm } from "@/features/workspaces/new-workspace-form";
import { memberCounts } from "@/features/workspaces/member-counts";
import { listMemberships } from "@/features/workspaces/queries";
import { requireWorkspace } from "@/features/workspaces/require-workspace";
import { workspaceDetails } from "@/features/workspaces/workspace-label";

export const dynamic = "force-dynamic";

export async function generateMetadata(): Promise<Metadata> {
  return pageTitle("workspaces");
}

export default async function WorkspacesPage() {
  const { session, workspace } = await requireWorkspace("/workspaces");
  const memberships = await listMemberships(session.user.id);
  const [counts, t, roleText] = await Promise.all([
    memberCounts(session.user.id, memberships.map((m) => m.workspaceId)),
    getTranslations("workspaces"),
    getTranslations("role"),
  ]);

  return (
    <AppFrame email={session.user.email} name={session.user.name} role={workspace.role} workspaceName={workspace.name} className="max-w-3xl space-y-6 p-6">
      <h1 className="text-2xl font-bold tracking-tight">{t("heading")}</h1>

      <section aria-labelledby="your-workspaces-heading">
        <Card>
          <CardHeader>
            <CardTitle id="your-workspaces-heading" className="text-base">{t("yours")}</CardTitle>
          </CardHeader>
          <CardContent>
            <ul className="divide-y">
              {memberships.map((m) => {
                const isCurrent = m.workspaceId === workspace.id;
                const detailsId = `workspace-details-${m.workspaceId}`;
                const details = workspaceDetails({ role: m.role, memberCount: counts.get(m.workspaceId) ?? 1 });
                return (
                  <li key={m.workspaceId} className="flex flex-wrap items-center justify-between gap-3 py-3 first:pt-0">
                    <div className="flex flex-wrap items-center gap-2 text-sm">
                      <span dir="auto" className="font-medium">{m.name}</span>
                      <span id={detailsId} className="text-muted-foreground">
                        {t("details", { role: roleText(details.roleKey), count: details.count })}
                      </span>
                      {isCurrent && <Badge>{t("current")}</Badge>}
                    </div>
                    {isCurrent ? (
                      <div className="flex flex-wrap gap-1">
                        <Button asChild variant="ghost" size="sm">
                          <Link href="/workspace">{t("membersAndInvites")}</Link>
                        </Button>
                        {m.role === "admin" && (
                          <Button asChild variant="ghost" size="sm">
                            <Link href="/workspace/settings">{t("settings")}</Link>
                          </Button>
                        )}
                      </div>
                    ) : (
                      <form action={switchWorkspaceAction}>
                        <input type="hidden" name="workspaceId" value={m.workspaceId} />
                        <Button type="submit" variant="outline" size="sm" aria-describedby={detailsId}>
                          {t.rich("switch", { name: m.name, hidden: (chunks) => <span className="sr-only">{chunks}</span> })}
                        </Button>
                      </form>
                    )}
                  </li>
                );
              })}
            </ul>
          </CardContent>
        </Card>
      </section>

      <section aria-labelledby="new-workspace-heading">
        <Card>
          <CardHeader>
            <CardTitle id="new-workspace-heading" className="text-base">{t("newHeading")}</CardTitle>
          </CardHeader>
          <CardContent>
            <ClientMessages namespaces={["workspaceForm"]}>
              <NewWorkspaceForm />
            </ClientMessages>
          </CardContent>
        </Card>
      </section>
    </AppFrame>
  );
}
