import type { Locale } from "@repo/i18n";
import { Button } from "@repo/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@repo/ui/card";
import Link from "next/link";
import { useTranslations } from "next-intl";

import { formatDueDate } from "@/features/tasks/due-dates";

export type ReadingRow = { id: string; visitId: string; formName: string; visitedOn: string; authorName: string | null };

/**
 * Readings (task 061), in the order given (newest first): each the form's name linking to the reading, the
 * visit's day (on the project page) and who filled it in. "Add a reading" when `addHref` is given (on a visit's
 * page, for those who can work on the project). Text from the `readings` messages (task 100).
 */
export function ReadingsSection({
  projectId,
  readings,
  showVisitDates,
  addHref,
  locale,
}: {
  projectId: string;
  readings: ReadingRow[];
  showVisitDates: boolean;
  addHref?: string;
  locale: Locale;
}) {
  const t = useTranslations("readings");
  return (
    <section aria-labelledby="readings-heading">
      <Card>
        <CardHeader className="flex flex-row items-center justify-between gap-4 space-y-0">
          <CardTitle id="readings-heading" className="text-base">{t("heading")}</CardTitle>
          {addHref && (
            <Button asChild variant="outline" size="sm">
              <Link href={addHref}>{t("add")}</Link>
            </Button>
          )}
        </CardHeader>
        <CardContent className="text-sm">
          {readings.length === 0 ? (
            <p className="text-muted-foreground">{t("empty")}</p>
          ) : (
            <ul className="divide-y">
              {readings.map((reading) => (
                <li key={reading.id} className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 py-2 first:pt-0">
                  <Link href={`/projects/${projectId}/visits/${reading.visitId}/readings/${reading.id}`} dir="auto" className="font-medium hover:underline">
                    {reading.formName}
                  </Link>
                  <span className="text-muted-foreground">
                    {showVisitDates && (
                      <>
                        {t.rich("visitOn", {
                          date: formatDueDate(reading.visitedOn, locale),
                          time: (chunks) => <time dateTime={reading.visitedOn}>{chunks}</time>,
                        })}
                        {reading.authorName && " · "}
                      </>
                    )}
                    <bdi>{reading.authorName}</bdi>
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
