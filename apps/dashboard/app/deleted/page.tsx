import { formatDateTime } from "@repo/i18n";
import { Card } from "@repo/ui/card";
import { Table, TableBody, TableCaption, TableCell, TableHead, TableHeader, TableRow } from "@repo/ui/table";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getTranslations } from "next-intl/server";

import { canRestore, canSeeDeleted } from "@/features/access/scope";
import { deletedKindLabelKey } from "@/features/deleted/deleted-kind";
import { listDeleted } from "@/features/deleted/queries";
import { RestoreForm } from "@/features/deleted/restore-form";
import { ClientMessages } from "@/features/language/client-messages";
import { pageLocale } from "@/features/language/page-locale";
import { AppFrame } from "@/features/layout/app-frame";
import { pageTitle } from "@/features/layout/page-title";
import { requireWorkspace } from "@/features/workspaces/require-workspace";

export const dynamic = "force-dynamic";

export async function generateMetadata(): Promise<Metadata> {
  return pageTitle("deleted");
}

/**
 * The current workspace's deleted items (design rule 8): admins and auditors see them, admins restore them;
 * partners get a not-found page.
 */
export default async function DeletedPage() {
  const { session, workspace } = await requireWorkspace("/deleted");
  if (!canSeeDeleted(workspace.role)) {
    notFound();
  }
  const [locale, visitsText] = await Promise.all([pageLocale(), getTranslations("visits")]);
  const items = await listDeleted(session.user.id, workspace.id, locale, visitsText);
  const restore = canRestore(workspace.role);
  const [t, kindText] = await Promise.all([getTranslations("deleted"), getTranslations("deletedKind")]);

  return (
    <AppFrame email={session.user.email} name={session.user.name} role={workspace.role} workspaceName={workspace.name} className="max-w-5xl space-y-6 p-6">
      <div className="space-y-1">
        <h1 className="text-2xl font-bold tracking-tight">{t("heading")}</h1>
        <p className="text-sm text-muted-foreground">{t("explain")}</p>
      </div>

      {items.length === 0 ? (
        <Card className="border-dashed p-8 text-center text-muted-foreground">{t("empty")}</Card>
      ) : (
        <ClientMessages namespaces={["deleted"]}>
          <Table>
            <TableCaption className="sr-only">{t("table.caption")}</TableCaption>
            <TableHeader>
              <TableRow>
                <TableHead>{t("table.item")}</TableHead>
                <TableHead>{t("table.kind")}</TableHead>
                <TableHead>{t("table.in")}</TableHead>
                <TableHead>{t("table.deleted")}</TableHead>
                {restore && <TableHead><span className="sr-only">{t("table.restore")}</span></TableHead>}
              </TableRow>
            </TableHeader>
            <TableBody>
              {items.map((item) => (
                <TableRow key={`${item.kind}:${item.id}`}>
                  <TableHead scope="row" className="font-medium"><span dir="auto">{item.name}</span></TableHead>
                  <TableCell>{kindText(deletedKindLabelKey(item.kind))}</TableCell>
                  <TableCell className="text-muted-foreground">{item.where ? <bdi>{item.where}</bdi> : "—"}</TableCell>
                  <TableCell className="text-muted-foreground">
                    <time dateTime={item.deletedAt.toISOString()}>{t("at", { time: formatDateTime(item.deletedAt, locale) })}</time>
                    {item.deletedByName && (
                      <span> {t.rich("by", { name: item.deletedByName, bdi: (chunks) => <bdi>{chunks}</bdi> })}</span>
                    )}
                  </TableCell>
                  {restore && (
                    <TableCell className="text-end">
                      <RestoreForm kind={item.kind} id={item.id} name={item.name} />
                    </TableCell>
                  )}
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </ClientMessages>
      )}
    </AppFrame>
  );
}
