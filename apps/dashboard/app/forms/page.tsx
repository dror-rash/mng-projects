import { Button } from "@repo/ui/button";
import { Card } from "@repo/ui/card";
import { Table, TableBody, TableCaption, TableCell, TableHead, TableHeader, TableRow } from "@repo/ui/table";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { getTranslations } from "next-intl/server";

import { canBuildReadingForms, canSeeReadingForms } from "@/features/access/scope";
import { AppFrame } from "@/features/layout/app-frame";
import { pageTitle } from "@/features/layout/page-title";
import { formStatusLabelKey } from "@/features/reading-forms/form-status";
import { listReadingForms } from "@/features/reading-forms/queries";
import { requireWorkspace } from "@/features/workspaces/require-workspace";

export const dynamic = "force-dynamic";

export async function generateMetadata(): Promise<Metadata> {
  return pageTitle("readingForms");
}

/** The current workspace's reading forms (task 060): admins and auditors; others get a not-found page. */
export default async function ReadingFormsPage() {
  const { session, workspace } = await requireWorkspace("/forms");
  if (!canSeeReadingForms(workspace.role)) {
    notFound();
  }
  const [forms, t, statusText] = await Promise.all([
    listReadingForms(session.user.id, workspace.id),
    getTranslations("readingForms"),
    getTranslations("formStatus"),
  ]);

  return (
    <AppFrame email={session.user.email} name={session.user.name} role={workspace.role} workspaceName={workspace.name} className="max-w-4xl space-y-6 p-6">
      <nav aria-label={t("breadcrumb")} className="text-sm text-muted-foreground">
        <Link href="/workspace/settings" className="hover:underline">{t("workspaceSettings")}</Link>
      </nav>
      <div className="flex items-center justify-between gap-4">
        <h1 className="text-2xl font-bold tracking-tight">{t("heading")}</h1>
        {canBuildReadingForms(workspace.role) && (
          <Button asChild>
            <Link href="/forms/new">{t("newForm")}</Link>
          </Button>
        )}
      </div>

      {forms.length === 0 ? (
        <Card className="border-dashed p-8 text-center text-muted-foreground">
          {t("empty")}
        </Card>
      ) : (
        <Table>
          <TableCaption className="sr-only">{t("heading")}</TableCaption>
          <TableHeader>
            <TableRow>
              <TableHead>{t("columns.form")}</TableHead>
              <TableHead>{t("columns.status")}</TableHead>
              <TableHead>{t("columns.fields")}</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {forms.map((form) => (
              <TableRow key={form.id}>
                <TableHead scope="row">
                  <Link href={`/forms/${form.id}`} dir="auto" className="hover:underline">
                    {form.name}
                  </Link>
                </TableHead>
                <TableCell>{statusText(formStatusLabelKey(form.status))}</TableCell>
                <TableCell>{t("fieldCount", { count: form.fieldCount })}</TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      )}
    </AppFrame>
  );
}
