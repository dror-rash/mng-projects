import { Button } from "@repo/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@repo/ui/card";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { getTranslations } from "next-intl/server";

import { recordTitle } from "@/features/layout/page-title";
import { deleteProjectAction } from "@/features/projects/actions";
import { getProjectForUser } from "@/features/projects/queries";
import { requireWorkspace } from "@/features/workspaces/require-workspace";

export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: { params: Promise<{ projectId: string }> }): Promise<Metadata> {
  const { projectId } = await params;
  return recordTitle("deleteProject", async (userId) => (await getProjectForUser(userId, projectId))?.name);
}

export default async function DeleteProjectPage({ params }: { params: Promise<{ projectId: string }> }) {

  const { projectId } = await params;
  const { session } = await requireWorkspace(`/projects/${projectId}/delete`);
  const project = await getProjectForUser(session.user.id, projectId);
  // Someone who can't change it gets the same page as for a missing project.
  if (!project?.canChange) {
    notFound();
  }
  const t = await getTranslations("projectDelete");

  return (
    <main className="mx-auto flex min-h-screen max-w-lg items-center p-6">
      <Card className="w-full">
        <CardHeader>
          <CardTitle>{t.rich("heading", { name: project.name, bdi: (chunks) => <bdi>{chunks}</bdi> })}</CardTitle>
          <CardDescription>
            {t("description")}
          </CardDescription>
        </CardHeader>
        <CardContent>
          <form action={deleteProjectAction} className="flex gap-2">
            <input type="hidden" name="projectId" value={project.id} />
            <Button type="submit" variant="destructive">{t("confirm")}</Button>
            <Button asChild variant="ghost">
              <Link href={`/projects/${project.id}`}>{t("cancel")}</Link>
            </Button>
          </form>
        </CardContent>
      </Card>
    </main>
  );
}
