import { Button } from "@repo/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@repo/ui/card";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { getTranslations } from "next-intl/server";

import { recordTitle } from "@/features/layout/page-title";
import { deleteSiteAction } from "@/features/sites/actions";
import { getSiteForUser, listProjectsAtSite } from "@/features/sites/queries";
import { requireWorkspace } from "@/features/workspaces/require-workspace";

export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: { params: Promise<{ siteId: string }> }): Promise<Metadata> {
  const { siteId } = await params;
  return recordTitle("deleteSite", async (userId) => (await getSiteForUser(userId, siteId))?.name);
}

export default async function DeleteSitePage({ params }: { params: Promise<{ siteId: string }> }) {
  const { siteId } = await params;
  const { session } = await requireWorkspace(`/sites/${siteId}/delete`);
  const site = await getSiteForUser(session.user.id, siteId);
  // Someone who can't change it gets the same page as for a missing site.
  if (!site?.canChange) {
    notFound();
  }
  // A site in use stays (task 055): say where the projects are instead of offering the delete.
  const [projects, t] = await Promise.all([listProjectsAtSite(session.user.id, site.id), getTranslations("siteDelete")]);

  return (
    <main className="mx-auto flex min-h-screen max-w-lg items-center p-6">
      <Card className="w-full">
        <CardHeader>
          <CardTitle>{t.rich("title", { name: site.name, bdi: (chunks) => <bdi>{chunks}</bdi> })}</CardTitle>
          <CardDescription>
            {projects.length > 0 ? t.rich("inUse", { projects: projects.join(", "), bdi: (chunks) => <bdi>{chunks}</bdi> }) : t("explain")}
          </CardDescription>
        </CardHeader>
        <CardContent>
          {projects.length > 0 ? (
            <Button asChild variant="outline">
              <Link href={`/sites/${site.id}`}>{t("back")}</Link>
            </Button>
          ) : (
            <form action={deleteSiteAction} className="flex gap-2">
              <input type="hidden" name="siteId" value={site.id} />
              <Button type="submit" variant="destructive">{t("confirm")}</Button>
              <Button asChild variant="ghost">
                <Link href={`/sites/${site.id}`}>{t("cancel")}</Link>
              </Button>
            </form>
          )}
        </CardContent>
      </Card>
    </main>
  );
}
