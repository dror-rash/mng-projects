import { Card, CardContent, CardHeader, CardTitle } from "@repo/ui/card";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getTranslations } from "next-intl/server";

import { ClientMessages } from "@/features/language/client-messages";
import { AppFrame } from "@/features/layout/app-frame";
import { pageTitle } from "@/features/layout/page-title";
import { recordWorkspace } from "@/features/layout/record-workspace";
import { firstParam } from "@/features/navigation/search-params";
import { getOrganizationForUser } from "@/features/organizations/queries";
import { SiteForm } from "@/features/sites/site-form";
import { requireWorkspace } from "@/features/workspaces/require-workspace";

export const dynamic = "force-dynamic";

type SearchParams = Promise<Record<string, string | string[] | undefined>>;

export async function generateMetadata(): Promise<Metadata> {
  return pageTitle("newSite");
}

/** A new site for the customer in `?customer=` (task 054). Admins only; anyone else gets "Customer not found". */
export default async function NewSitePage({ searchParams }: { searchParams: SearchParams }) {
  const customerId = firstParam((await searchParams).customer) ?? "";
  const { session, workspace } = await requireWorkspace(`/sites/new?customer=${encodeURIComponent(customerId)}`);
  const customer = customerId ? await getOrganizationForUser(session.user.id, customerId, "customer") : null;
  if (!customer?.canChange) {
    notFound();
  }
  const t = await getTranslations("siteForm");
  const bdi = (chunks: React.ReactNode) => <bdi>{chunks}</bdi>;

  return (
    <AppFrame email={session.user.email} name={session.user.name} role={workspace.role} {...await recordWorkspace(session.user.id, workspace, customer.workspaceId)} className="max-w-3xl p-6">
      <Card>
        <CardHeader>
          <CardTitle>
            {customer.parentName
              ? t.rich("newHeadingSub", { parent: customer.parentName, name: customer.name, bdi })
              : t.rich("newHeading", { name: customer.name, bdi })}
          </CardTitle>
        </CardHeader>
        <CardContent>
          <ClientMessages namespaces={["siteForm"]}>
            <SiteForm customerId={customer.id} />
          </ClientMessages>
        </CardContent>
      </Card>
    </AppFrame>
  );
}
