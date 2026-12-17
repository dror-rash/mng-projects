import { Badge } from "@repo/ui/badge";
import { Button } from "@repo/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@repo/ui/card";
import Link from "next/link";
import { useTranslations } from "next-intl";

import { organizationStatusLabelKey } from "./organization-kinds";

type SubCompany = { id: string; name: string; status: string; primaryContactName: string | null; siteCount: number };

/**
 * A top-level customer's sub-companies (task 053), each with how many sites it has (task 072), and a
 * "New sub-company" link for admins (`canAdd`). Links are `next/link` paths within the zone. Its text comes from
 * the `subCompanies` and `organizationStatus` messages.
 */
export function SubCompaniesSection({
  parentId,
  subCompanies,
  canAdd,
}: {
  parentId: string;
  subCompanies: SubCompany[];
  canAdd: boolean;
}) {
  const t = useTranslations("subCompanies");
  const statusText = useTranslations("organizationStatus");
  return (
    <section aria-labelledby="sub-companies-heading">
      <Card>
        <CardHeader className="flex flex-row items-center justify-between gap-4 space-y-0">
          <CardTitle id="sub-companies-heading" className="text-base">{t("heading")}</CardTitle>
          {canAdd && (
            <Button asChild variant="outline" size="sm">
              <Link href={`/customers/new?parent=${parentId}`}>{t("new")}</Link>
            </Button>
          )}
        </CardHeader>
        <CardContent>
          {subCompanies.length === 0 ? (
            <p className="text-sm text-muted-foreground">
              {canAdd ? t("emptyCanAdd") : t("empty")}
            </p>
          ) : (
            <ul className="divide-y">
              {subCompanies.map((c) => (
                <li key={c.id} className="flex flex-wrap items-center justify-between gap-2 py-2 first:pt-0 last:pb-0">
                  <span className="flex items-center gap-2">
                    <Link href={`/customers/${c.id}`} dir="auto" className="text-sm font-medium hover:underline">{c.name}</Link>
                    <Badge variant="outline">{statusText(organizationStatusLabelKey(c.status))}</Badge>
                  </span>
                  <span className="flex items-center gap-3 text-xs text-muted-foreground">
                    <span>{t("siteCount", { count: c.siteCount })}</span>
                    {c.primaryContactName && <span dir="auto">{c.primaryContactName}</span>}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </CardContent>
      </Card>
    </section>
  );
}
