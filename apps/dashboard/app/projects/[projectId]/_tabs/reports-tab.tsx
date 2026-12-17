import { deleteAttachmentAction } from "@/features/attachments/actions";
import { AttachmentUploader } from "@/features/attachments/attachment-uploader";
import { listProjectReports } from "@/features/attachments/queries";
import { ReportsSection } from "@/features/attachments/reports-section";
import { ClientMessages } from "@/features/language/client-messages";
import { pageLocale } from "@/features/language/page-locale";

import type { PageProject } from "./types";

/** The Reports tab (task 122): the project's reports. */
export async function ReportsTab({ userId, project }: { userId: string; project: PageProject }) {
  const [reports, locale] = await Promise.all([listProjectReports(userId, project.id), pageLocale()]);
  return (
    <ReportsSection
      projectId={project.id}
      reports={reports}
      locale={locale}
      uploader={
        project.canWork ? (
          <ClientMessages namespaces={["attachments"]}>
            <AttachmentUploader visitId={null} kinds={["report"]} />
          </ClientMessages>
        ) : undefined
      }
      deleteAction={project.canWork ? deleteAttachmentAction : undefined}
    />
  );
}
