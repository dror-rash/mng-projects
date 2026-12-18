import { Card, CardContent, CardHeader, CardTitle } from "@repo/ui/card";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getTranslations } from "next-intl/server";

import { canChangeCustomers } from "@/features/access/scope";
import { ClientMessages } from "@/features/language/client-messages";
import { AppFrame } from "@/features/layout/app-frame";
import { pageTitle } from "@/features/layout/page-title";
import { firstParam } from "@/features/navigation/search-params";
import { CustomerForm } from "@/features/organizations/customer-form";
import { listParentChoices } from "@/features/organizations/queries";
import { requireWorkspace } from "@/features/workspaces/require-workspace";

export const dynamic = "force-dynamic";

type SearchParams = Promise<Record<string, string | string[] | undefined>>;

export async function generateMetadata(): Promise<Metadata> {
  return pageTitle("newCustomer");
}

export default async function NewCustomerPage({ searchParams }: { searchParams: SearchParams }) {
  const parent = firstParam((await searchParams).parent);
  const { session, workspace } = await requireWorkspace(parent ? `/customers/new?parent=${encodeURIComponent(parent)}` : "/customers/new");
  if (!canChangeCustomers(workspace.role)) {
    notFound();
  }
  const [parentChoices, t] = await Promise.all([listParentChoices(session.user.id, workspace.id), getTranslations("customerForm")]);
  // Only a parent the select offers is preselected; anything else starts as None.
  const defaultParentId = parentChoices.some((c) => c.id === parent) ? parent : undefined;

  return (
    <AppFrame email={session.user.email} name={session.user.name} role={workspace.role} workspaceName={workspace.name} className="max-w-3xl p-6">
      <Card>
        <CardHeader>
          <CardTitle>{defaultParentId ? t("newSubHeading") : t("newHeading")}</CardTitle>
        </CardHeader>
        <CardContent>
          <ClientMessages namespaces={["customerForm", "organizationStatus"]}>
            <CustomerForm workspaceId={workspace.id} parentChoices={parentChoices} defaultParentId={defaultParentId} />
          </ClientMessages>
        </CardContent>
      </Card>
    </AppFrame>
  );
}
