import { Card, CardContent, CardHeader, CardTitle } from "@repo/ui/card";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getTranslations } from "next-intl/server";

import { ClientMessages } from "@/features/language/client-messages";
import { AppFrame } from "@/features/layout/app-frame";
import { recordTitle } from "@/features/layout/page-title";
import { recordWorkspace } from "@/features/layout/record-workspace";
import { ContactForm } from "@/features/organizations/contacts/contact-form";
import { getOrganizationContact } from "@/features/organizations/contacts/queries";
import { getOrganizationForUser } from "@/features/organizations/queries";
import { requireWorkspace } from "@/features/workspaces/require-workspace";

export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: { params: Promise<{ customerId: string; contactId: string }> }): Promise<Metadata> {
  const { customerId, contactId } = await params;
  // As the page: only whoever can change the customer sees the contact's form.
  return recordTitle("editContact", async (userId) => {
    const customer = await getOrganizationForUser(userId, customerId, "customer");
    return customer?.canChange ? (await getOrganizationContact(userId, customer.id, contactId))?.name : null;
  });
}

export default async function EditContactPage({
  params,
}: {
  params: Promise<{ customerId: string; contactId: string }>;
}) {
  const { customerId, contactId } = await params;
  const { session, workspace } = await requireWorkspace(`/customers/${customerId}/contacts/${contactId}/edit`);
  const customer = await getOrganizationForUser(session.user.id, customerId, "customer");
  const contact = customer?.canChange ? await getOrganizationContact(session.user.id, customer.id, contactId) : null;
  // Someone who can't change the customer gets the same page as for a missing contact.
  if (!customer || !contact) {
    notFound();
  }

  const t = await getTranslations("contactForm");

  return (
    <AppFrame email={session.user.email} name={session.user.name} role={workspace.role} {...await recordWorkspace(session.user.id, workspace, customer.workspaceId)} className="max-w-2xl p-6">
      <Card>
        <CardHeader>
          <CardTitle>{t.rich("editHeading", { name: customer.name, bdi: (chunks) => <bdi>{chunks}</bdi> })}</CardTitle>
        </CardHeader>
        <CardContent>
          <ClientMessages namespaces={["contactForm"]}>
            <ContactForm owner={{ kind: "customer", id: customer.id }} contact={contact} />
          </ClientMessages>
        </CardContent>
      </Card>
    </AppFrame>
  );
}
