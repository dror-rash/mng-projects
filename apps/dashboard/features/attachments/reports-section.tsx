import { formatDay, type Locale } from "@repo/i18n";
import { Button } from "@repo/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@repo/ui/card";
import { useTranslations } from "next-intl";
import type { ReactNode } from "react";

import { formatSize } from "./format-size";

type Report = {
  id: string;
  fileName: string;
  sizeBytes: number;
  uploaderName: string | null;
  uploadedAt: Date;
  canDelete: boolean;
};

/**
 * A project's uploaded reports (task 064): each by name (downloaded through `/attachments/<id>`, which
 * checks access), size, who uploaded it and when, newest first. The `uploader` (for those who can work on
 * the project) and `deleteAction` come from the page; a report's Delete shows to its uploader and admins. Text
 * from the `attachments` messages (task 100).
 */
export function ReportsSection({
  projectId,
  reports,
  uploader,
  deleteAction,
  locale,
}: {
  projectId: string;
  reports: Report[];
  uploader?: ReactNode;
  deleteAction?: (formData: FormData) => void | Promise<void>;
  locale: Locale;
}) {
  const t = useTranslations("attachments");
  return (
    <section aria-labelledby="reports-heading">
      <input type="hidden" name="projectId" value={projectId} />
      <Card>
        <CardHeader>
          <CardTitle id="reports-heading" className="text-base">{t("reportsHeading")}</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4 text-sm">
          {uploader}
          {reports.length === 0 ? (
            <p className="text-muted-foreground">{t("noReports")}</p>
          ) : (
            <ul className="divide-y">
              {reports.map((report) => (
                <li key={report.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
                  <div className="space-y-0.5">
                    <a href={`/dashboard/attachments/${report.id}`} dir="auto" className="font-medium hover:underline">{report.fileName}</a>
                    <div className="text-xs text-muted-foreground">
                      <bdi dir="ltr">{formatSize(report.sizeBytes, locale)}</bdi>
                      {report.uploaderName && <> · <bdi>{report.uploaderName}</bdi></>}
                      {" · "}
                      <time dateTime={report.uploadedAt.toISOString()}>{formatDay(report.uploadedAt, locale)}</time>
                    </div>
                  </div>
                  {deleteAction && report.canDelete && (
                    <form action={deleteAction}>
                      <input type="hidden" name="projectId" value={projectId} />
                      <input type="hidden" name="attachmentId" value={report.id} />
                      <Button type="submit" variant="ghost" size="sm">
                        {t.rich("delete", { name: report.fileName, hidden: (chunks) => <span className="sr-only">{chunks}</span> })}
                      </Button>
                    </form>
                  )}
                </li>
              ))}
            </ul>
          )}
        </CardContent>
      </Card>
    </section>
  );
}
