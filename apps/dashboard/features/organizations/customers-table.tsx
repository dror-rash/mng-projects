import { Badge } from "@repo/ui/badge";
import { Card } from "@repo/ui/card";
import { Table, TableBody, TableCaption, TableCell, TableHead, TableHeader, TableRow } from "@repo/ui/table";
import Link from "next/link";
import { useTranslations } from "next-intl";

import { organizationStatusLabelKey } from "./organization-kinds";

type CustomerRow = {
  id: string;
  name: string;
  status: string;
  tags: string[];
  subCompanyCount: number;
  siteCount: number;
  projectCount: number;
  primaryContactName: string | null;
};

// Keys in the `customers.table` messages (ADR-0011).
const COLUMNS = ["customer", "status", "subCompanies", "sites", "projects", "primaryContact"] as const;

/**
 * The Customers table (task 072): top-level customers, each named by its link with its tags under it,
 * with its status, how many sub-companies, sites and projects it has (with its sub-companies'), and its
 * primary contact. Says so when there are none, or none match the filters (`filtered`). Its text comes from the
 * `customers` and `organizationStatus` messages (a Server Component here; `MessagesProvider` in tests).
 */
export function CustomersTable({
  customers,
  filtered,
  canAdd,
}: {
  customers: CustomerRow[];
  filtered: boolean;
  /** Admins add customers: the empty table says how. */
  canAdd: boolean;
}) {
  const t = useTranslations("customers");
  const statusText = useTranslations("organizationStatus");
  if (customers.length === 0) {
    return (
      <Card className="border-dashed p-8 text-center text-muted-foreground">
        {filtered ? (
          <>
            {t("noMatch")}{" "}
            <Link href="/customers" className="underline">{t("clearFilters")}</Link>
          </>
        ) : canAdd ? (
          t("emptyCanAdd")
        ) : (
          t("empty")
        )}
      </Card>
    );
  }

  return (
    <Table>
      <TableCaption className="sr-only">{t("table.caption")}</TableCaption>
      <TableHeader>
        <TableRow>
          {COLUMNS.map((column) => (
            <TableHead key={column}>{t(`table.${column}`)}</TableHead>
          ))}
        </TableRow>
      </TableHeader>
      <TableBody>
        {customers.map((c) => (
          <TableRow key={c.id}>
            <TableHead scope="row" className="h-auto py-2 whitespace-normal">
              <Link href={`/customers/${c.id}`} dir="auto" className="hover:underline">
                {c.name}
              </Link>
              {c.tags.length > 0 && (
                <div className="mt-1 flex flex-wrap gap-1">
                  {c.tags.map((tag) => (
                    <Badge key={tag} variant="outline" dir="auto">{tag}</Badge>
                  ))}
                </div>
              )}
            </TableHead>
            <TableCell>
              <Badge>{statusText(organizationStatusLabelKey(c.status))}</Badge>
            </TableCell>
            <TableCell className="tabular-nums">{c.subCompanyCount}</TableCell>
            <TableCell className="tabular-nums">{c.siteCount}</TableCell>
            <TableCell className="tabular-nums">{c.projectCount}</TableCell>
            <TableCell>{c.primaryContactName ? <bdi>{c.primaryContactName}</bdi> : <span className="text-muted-foreground">—</span>}</TableCell>
          </TableRow>
        ))}
      </TableBody>
    </Table>
  );
}
