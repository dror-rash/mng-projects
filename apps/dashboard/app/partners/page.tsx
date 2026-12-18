import { Button } from "@repo/ui/button";
import { Card } from "@repo/ui/card";
import { Table, TableBody, TableCaption, TableCell, TableHead, TableHeader, TableRow } from "@repo/ui/table";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { getTranslations } from "next-intl/server";

import { canChangeCustomers, canSeePartners } from "@/features/access/scope";
import { AppFrame } from "@/features/layout/app-frame";
import { pageTitle } from "@/features/layout/page-title";
import { listPartners } from "@/features/partners/queries";
import { requireWorkspace } from "@/features/workspaces/require-workspace";

export const dynamic = "force-dynamic";

export async function generateMetadata(): Promise<Metadata> {
  return pageTitle("partners");
}

/** The current workspace's partner companies (admins and auditors; partners get a not-found page). */
export default async function PartnersPage() {
  const { session, workspace } = await requireWorkspace("/partners");
  if (!canSeePartners(workspace.role)) {
    notFound();
  }
  const [partners, t] = await Promise.all([listPartners(session.user.id, workspace.id), getTranslations("partners")]);

  return (
    <AppFrame email={session.user.email} name={session.user.name} role={workspace.role} workspaceName={workspace.name} className="max-w-4xl space-y-6 p-6">
      <div className="flex items-center justify-between gap-4">
        <h1 className="text-2xl font-bold tracking-tight">{t("heading")}</h1>
        {/* Partners are changed by whoever changes customers: admins. */}
        {canChangeCustomers(workspace.role) && (
          <Button asChild>
            <Link href="/partners/new">{t("new")}</Link>
          </Button>
        )}
      </div>

      {partners.length === 0 ? (
        <Card className="border-dashed p-8 text-center text-muted-foreground">
          {t("empty")}
        </Card>
      ) : (
        <Table>
          <TableCaption className="sr-only">{t("table.caption")}</TableCaption>
          <TableHeader>
            <TableRow>
              <TableHead>{t("table.partner")}</TableHead>
              <TableHead>{t("table.users")}</TableHead>
              <TableHead>{t("table.customers")}</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {partners.map((partner) => (
              <TableRow key={partner.id}>
                <TableHead scope="row">
                  <Link href={`/partners/${partner.id}`} dir="auto" className="hover:underline">
                    {partner.name}
                  </Link>
                </TableHead>
                <TableCell>{t("userCount", { count: partner.userCount })}</TableCell>
                <TableCell>{t("customerCount", { count: partner.customerCount })}</TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      )}
    </AppFrame>
  );
}
