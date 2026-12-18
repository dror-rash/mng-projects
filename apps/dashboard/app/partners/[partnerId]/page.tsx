import { Button } from "@repo/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@repo/ui/card";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { getTranslations } from "next-intl/server";

import { ClientMessages } from "@/features/language/client-messages";
import { AppFrame } from "@/features/layout/app-frame";
import { recordTitle } from "@/features/layout/page-title";
import { recordWorkspace } from "@/features/layout/record-workspace";
import { deletePartnerAction } from "@/features/partners/actions";
import { AssignCustomerForm, UnassignCustomerForm } from "@/features/partners/assign-customer-form";
import { getPartnerForUser } from "@/features/partners/queries";
import { requireWorkspace } from "@/features/workspaces/require-workspace";

export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: { params: Promise<{ partnerId: string }> }): Promise<Metadata> {
  const { partnerId } = await params;
  return recordTitle("partner", async (userId) => (await getPartnerForUser(userId, partnerId))?.name);
}

/** A partner company: its customers (admins assign them) and its users. Admins and auditors only. */
export default async function PartnerPage({ params }: { params: Promise<{ partnerId: string }> }) {
  const { partnerId } = await params;
  const { session, workspace } = await requireWorkspace(`/partners/${partnerId}`);
  const partner = await getPartnerForUser(session.user.id, partnerId);
  if (!partner) {
    notFound();
  }
  const t = await getTranslations("partnerPage");

  return (
    <AppFrame email={session.user.email} name={session.user.name} role={workspace.role} {...await recordWorkspace(session.user.id, workspace, partner.workspaceId)} className="max-w-3xl space-y-6 p-6">
      <nav aria-label={t("breadcrumb")} className="text-sm text-muted-foreground">
        <Link href="/partners" className="hover:underline">{t("partners")}</Link>
      </nav>
      <h1 dir="auto" className="text-2xl font-bold tracking-tight">{partner.name}</h1>

      <section aria-labelledby="customers-heading">
        <Card>
          <CardHeader>
            <CardTitle id="customers-heading" className="text-base">{t("customers")}</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <ClientMessages namespaces={["partnerPage"]}>
              {partner.customers.length === 0 ? (
                <p className="text-sm text-muted-foreground">{t("noCustomers")}</p>
              ) : (
                <ul className="divide-y">
                  {partner.customers.map((customer) => (
                    <li key={customer.id} className="flex items-center justify-between gap-3 py-2 text-sm first:pt-0">
                      <Link href={`/customers/${customer.id}`} dir="auto" className="font-medium hover:underline">
                        {customer.label}
                      </Link>
                      {partner.canChange && <UnassignCustomerForm partnerId={partner.id} customer={customer} />}
                    </li>
                  ))}
                </ul>
              )}
              {partner.canChange &&
                (partner.assignable.length > 0 ? (
                  <AssignCustomerForm partnerId={partner.id} customers={partner.assignable} />
                ) : (
                  <p className="text-sm text-muted-foreground">{t("noMoreCustomers")}</p>
                ))}
            </ClientMessages>
          </CardContent>
        </Card>
      </section>

      <section aria-labelledby="users-heading">
        <Card>
          <CardHeader>
            <CardTitle id="users-heading" className="text-base">{t("users")}</CardTitle>
          </CardHeader>
          <CardContent className="space-y-2">
            {partner.users.length === 0 ? (
              <p className="text-sm text-muted-foreground">{t("noUsers")}</p>
            ) : (
              <ul className="divide-y">
                {partner.users.map((user) => (
                  <li key={user.userId} className="py-2 text-sm first:pt-0">
                    <div dir="auto" className="font-medium">{user.name}</div>
                    <div dir="auto" className="text-muted-foreground">{user.email}</div>
                  </li>
                ))}
              </ul>
            )}
            {partner.canChange && (
              <p className="text-sm text-muted-foreground">
                {t.rich("inviteUsers", {
                  name: partner.name,
                  bdi: (chunks) => <bdi>{chunks}</bdi>,
                  link: (chunks) => (
                    <Link href="/workspace" className="underline">
                      {chunks}
                    </Link>
                  ),
                })}
              </p>
            )}
          </CardContent>
        </Card>
      </section>

      {partner.canChange && (
        <section aria-labelledby="delete-heading" className="space-y-2">
          <h2 id="delete-heading" className="text-base font-semibold">{t("deleteHeading")}</h2>
          <p className="text-sm text-muted-foreground">
            {t("deleteExplain")}
          </p>
          <form action={deletePartnerAction}>
            <input type="hidden" name="partnerId" value={partner.id} />
            <Button type="submit" variant="destructive">{t("delete")}</Button>
          </form>
        </section>
      )}
    </AppFrame>
  );
}
