import { Button } from "@repo/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@repo/ui/card";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { getTranslations } from "next-intl/server";

import { canChange } from "@/features/access/scope";
import { ClientMessages } from "@/features/language/client-messages";
import { pageLocale } from "@/features/language/page-locale";
import { AppFrame } from "@/features/layout/app-frame";
import { recordTitle } from "@/features/layout/page-title";
import { recordWorkspace } from "@/features/layout/record-workspace";
import { ContactForm } from "@/features/organizations/contacts/contact-form";
import { listSiteProjects } from "@/features/projects/queries";
import { removeSiteContactAction } from "@/features/sites/actions";
import { formatCoordinate } from "@/features/sites/coordinates";
import { mapsLink } from "@/features/sites/maps-link";
import { getSiteForUser, listSiteContacts } from "@/features/sites/queries";
import { canStartProjectAt } from "@/features/sites/site-choices";
import { SiteContactsSection } from "@/features/sites/site-contacts-section";
import { SiteProjectsSection } from "@/features/sites/site-projects-section";
import { summarizeProjectStatusCounts } from "@/features/tasks/progress";
import { countTasksByProjectAndStatus } from "@/features/tasks/queries";
import { requireWorkspace } from "@/features/workspaces/require-workspace";

export const dynamic = "force-dynamic";

function Detail({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="space-y-1">
      <dt className="text-xs font-medium uppercase tracking-wide text-muted-foreground">{label}</dt>
      <dd className="text-sm">{children}</dd>
    </div>
  );
}

const missing = <span className="text-muted-foreground">—</span>;

export async function generateMetadata({ params }: { params: Promise<{ siteId: string }> }): Promise<Metadata> {
  const { siteId } = await params;
  return recordTitle("site", async (userId) => (await getSiteForUser(userId, siteId))?.name);
}

/**
 * A site (task 054): where it is, how to get in and who to meet. Admins change it; auditors, and partners
 * with a project at it (task 055), read it, with the projects there they can see (task 072).
 */
export default async function SitePage({ params }: { params: Promise<{ siteId: string }> }) {
  const { siteId } = await params;
  const { session, workspace } = await requireWorkspace(`/sites/${siteId}`);
  const site = await getSiteForUser(session.user.id, siteId);
  if (!site) {
    notFound();
  }
  // Starting a project here: whoever may create projects, at one of their site choices (a partner: their customers').
  const partnerId = workspace.role === "partner" ? workspace.partnerId : null;
  const [contacts, projects, projectCounts, canStart, locale, t] = await Promise.all([
    listSiteContacts(session.user.id, site.id),
    listSiteProjects(session.user.id, site.id),
    countTasksByProjectAndStatus(session.user.id, site.workspaceId),
    canChange(workspace.role) ? canStartProjectAt(session.user.id, workspace.id, partnerId, site.id) : false,
    pageLocale(),
    getTranslations("sitePage"),
  ]);
  const maps = mapsLink(site);

  return (
    <AppFrame email={session.user.email} name={session.user.name} role={workspace.role} {...await recordWorkspace(session.user.id, workspace, site.workspaceId)} className="max-w-4xl space-y-6 p-6">
      {site.canSeeCustomer && (
        <nav aria-label={t("breadcrumb")} className="text-sm text-muted-foreground">
          <Link href="/customers" className="hover:underline">{t("customers")}</Link>
        </nav>
      )}

      <section className="flex flex-wrap items-start justify-between gap-4">
        <div className="space-y-1">
          <h1 dir="auto" className="text-2xl font-bold tracking-tight">{site.name}</h1>
          {/* Partners see the site of their project (task 055), and its customer's name only. */}
          {site.customerName && (
            <p className="text-sm text-muted-foreground">
              {t.rich("siteOf", {
                name: site.customerName,
                customer: (chunks) =>
                  site.canSeeCustomer ? (
                    <Link href={`/customers/${site.organizationId}`} dir="auto" className="font-medium text-foreground hover:underline">
                      {chunks}
                    </Link>
                  ) : (
                    <span dir="auto" className="font-medium text-foreground">{chunks}</span>
                  ),
              })}
            </p>
          )}
        </div>
        {site.canChange && (
          <div className="flex gap-2">
            <Button asChild variant="outline" size="sm">
              <Link href={`/sites/${site.id}/edit`}>{t("edit")}</Link>
            </Button>
            <Button asChild variant="ghost" size="sm">
              <Link href={`/sites/${site.id}/delete`}>{t("delete")}</Link>
            </Button>
          </div>
        )}
      </section>

      <Card>
        <CardHeader className="flex flex-row items-center justify-between gap-4 space-y-0">
          <CardTitle className="text-base">{t("where")}</CardTitle>
          {maps && (
            <Button asChild variant="outline" size="sm">
              <a href={maps} target="_blank" rel="noopener noreferrer">{t("openInMaps")}</a>
            </Button>
          )}
        </CardHeader>
        <CardContent>
          <dl className="grid gap-4 sm:grid-cols-2">
            <Detail label={t("address")}>
              {site.address ? <span dir="auto" className="whitespace-pre-wrap">{site.address}</span> : missing}
            </Detail>
            <Detail label={t("coordinates")}>
              {site.latitude !== null && site.longitude !== null ? (
                <bdi>{`${formatCoordinate(site.latitude)}, ${formatCoordinate(site.longitude)}`}</bdi>
              ) : (
                missing
              )}
            </Detail>
          </dl>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">{t("accessNotes")}</CardTitle>
        </CardHeader>
        <CardContent>
          {site.accessNotes ? (
            <p dir="auto" className="whitespace-pre-wrap text-sm">{site.accessNotes}</p>
          ) : (
            <p className="text-sm text-muted-foreground">
              {site.canChange ? t("nothingYetCanEdit") : t("nothingYet")}
            </p>
          )}
        </CardContent>
      </Card>

      <SiteProjectsSection
        siteId={site.id}
        projects={projects}
        progress={summarizeProjectStatusCounts(projectCounts)}
        canStart={canStart}
        locale={locale}
      />

      <SiteContactsSection
        siteId={site.id}
        contacts={contacts}
        removeAction={site.canChange ? removeSiteContactAction : undefined}
        addForm={
          site.canChange ? (
            <ClientMessages namespaces={["contactForm"]}>
              <ContactForm owner={{ kind: "site", id: site.id }} />
            </ClientMessages>
          ) : undefined
        }
      />
    </AppFrame>
  );
}
