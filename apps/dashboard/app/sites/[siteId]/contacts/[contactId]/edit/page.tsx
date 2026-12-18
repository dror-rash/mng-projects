import { Card, CardContent, CardHeader, CardTitle } from "@repo/ui/card";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getTranslations } from "next-intl/server";

import { ClientMessages } from "@/features/language/client-messages";
import { AppFrame } from "@/features/layout/app-frame";
import { recordTitle } from "@/features/layout/page-title";
import { recordWorkspace } from "@/features/layout/record-workspace";
import { ContactForm } from "@/features/organizations/contacts/contact-form";
import { getSiteContact, getSiteForUser } from "@/features/sites/queries";
import { requireWorkspace } from "@/features/workspaces/require-workspace";

export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: { params: Promise<{ siteId: string; contactId: string }> }): Promise<Metadata> {
  const { siteId, contactId } = await params;
  // As the page: only whoever can change the site sees the contact's form.
  return recordTitle("editContact", async (userId) => {
    const site = await getSiteForUser(userId, siteId);
    return site?.canChange ? (await getSiteContact(userId, site.id, contactId))?.name : null;
  });
}

export default async function EditSiteContactPage({ params }: { params: Promise<{ siteId: string; contactId: string }> }) {
  const { siteId, contactId } = await params;
  const { session, workspace } = await requireWorkspace(`/sites/${siteId}/contacts/${contactId}/edit`);
  const site = await getSiteForUser(session.user.id, siteId);
  const contact = site?.canChange ? await getSiteContact(session.user.id, site.id, contactId) : null;
  // Someone who can't change the site gets the same page as for a missing contact.
  if (!site || !contact) {
    notFound();
  }

  const t = await getTranslations("contactForm");

  return (
    <AppFrame email={session.user.email} name={session.user.name} role={workspace.role} {...await recordWorkspace(session.user.id, workspace, site.workspaceId)} className="max-w-2xl p-6">
      <Card>
        <CardHeader>
          <CardTitle>{t.rich("editHeading", { name: site.name, bdi: (chunks) => <bdi>{chunks}</bdi> })}</CardTitle>
        </CardHeader>
        <CardContent>
          <ClientMessages namespaces={["contactForm"]}>
            <ContactForm owner={{ kind: "site", id: site.id }} contact={contact} />
          </ClientMessages>
        </CardContent>
      </Card>
    </AppFrame>
  );
}
