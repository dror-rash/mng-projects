import { Button } from "@repo/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@repo/ui/card";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { getTranslations } from "next-intl/server";

import { recordTitle } from "@/features/layout/page-title";
import { deleteCustomerAction } from "@/features/organizations/actions";
import { getOrganizationForUser, listProjectsOfCustomer, listSubCompanies } from "@/features/organizations/queries";
import { requireWorkspace } from "@/features/workspaces/require-workspace";

export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: { params: Promise<{ customerId: string }> }): Promise<Metadata> {
  const { customerId } = await params;
  return recordTitle("deleteCustomer", async (userId) => (await getOrganizationForUser(userId, customerId, "customer"))?.name);
}

export default async function DeleteCustomerPage({ params }: { params: Promise<{ customerId: string }> }) {
  const { customerId } = await params;
  const { session } = await requireWorkspace(`/customers/${customerId}/delete`);
  const customer = await getOrganizationForUser(session.user.id, customerId, "customer");
  // Someone who can't change it gets the same page as for a missing customer.
  if (!customer?.canChange) {
    notFound();
  }
  // A company can't be deleted before its sub-companies (task 053).
  const subCompanies = await listSubCompanies(session.user.id, customer.workspaceId, customer.id);
  // Nor while projects are for it or at its sites (task 071): every project keeps a customer and a site.
  const projects = await listProjectsOfCustomer(session.user.id, customer.id);
  const blocked = subCompanies.length > 0 || projects.length > 0;
  const t = await getTranslations("customerDelete");
  const bdi = (chunks: React.ReactNode) => <bdi>{chunks}</bdi>;

  return (
    <main className="mx-auto flex min-h-screen max-w-lg items-center p-6">
      <Card className="w-full">
        <CardHeader>
          <CardTitle>{t.rich("title", { name: customer.name, bdi })}</CardTitle>
          <CardDescription>
            {subCompanies.length > 0 ? (
              t.rich("subCompaniesFirst", { names: subCompanies.map((c) => c.name).join(", "), bdi })
            ) : projects.length > 0 ? (
              t.rich("inUse", { projects: projects.join(", "), bdi })
            ) : (
              t("explain")
            )}
          </CardDescription>
        </CardHeader>
        <CardContent>
          {blocked ? (
            <Button asChild variant="outline">
              <Link href={`/customers/${customer.id}`}>{t.rich("back", { name: customer.name, bdi })}</Link>
            </Button>
          ) : (
            <form action={deleteCustomerAction} className="flex gap-2">
              <input type="hidden" name="customerId" value={customer.id} />
              <Button type="submit" variant="destructive">{t("confirm")}</Button>
              <Button asChild variant="ghost">
                <Link href={`/customers/${customer.id}`}>{t("cancel")}</Link>
              </Button>
            </form>
          )}
        </CardContent>
      </Card>
    </main>
  );
}
