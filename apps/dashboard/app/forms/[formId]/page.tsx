import { Badge } from "@repo/ui/badge";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { getTranslations } from "next-intl/server";

import { ClientMessages } from "@/features/language/client-messages";
import { AppFrame } from "@/features/layout/app-frame";
import { recordTitle } from "@/features/layout/page-title";
import { recordWorkspace } from "@/features/layout/record-workspace";
import { addFieldAction, archiveFormAction, publishFormAction, removeFieldAction } from "@/features/reading-forms/actions";
import { AddFieldForm } from "@/features/reading-forms/add-field-form";
import { FormActionButton } from "@/features/reading-forms/form-action-button";
import { FormFieldsSection } from "@/features/reading-forms/form-fields-section";
import { formStatusLabelKey } from "@/features/reading-forms/form-status";
import { getReadingFormForUser } from "@/features/reading-forms/queries";
import { requireWorkspace } from "@/features/workspaces/require-workspace";

export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: { params: Promise<{ formId: string }> }): Promise<Metadata> {
  const { formId } = await params;
  return recordTitle("readingForm", async (userId) => (await getReadingFormForUser(userId, formId))?.name);
}

/**
 * A reading form (task 060): its status, description and fields. Admins build a draft (add and remove
 * fields), publish it, and archive a published one. Admins and auditors only; anyone else, and a form of a
 * workspace they aren't in, gets "Form not found".
 */
export default async function ReadingFormPage({ params }: { params: Promise<{ formId: string }> }) {
  const { formId } = await params;
  const { session, workspace } = await requireWorkspace(`/forms/${formId}`);
  const form = await getReadingFormForUser(session.user.id, formId);
  if (!form) {
    notFound();
  }
  const hidden = { workspaceId: form.workspaceId, formId: form.id };
  const editing = form.canChange && form.status === "draft";
  const [t, statusText] = await Promise.all([getTranslations("readingForms"), getTranslations("formStatus")]);

  return (
    <AppFrame email={session.user.email} name={session.user.name} role={workspace.role} {...await recordWorkspace(session.user.id, workspace, form.workspaceId)} className="max-w-3xl space-y-6 p-6">
      <nav aria-label={t("breadcrumb")} className="text-sm text-muted-foreground">
        <Link href="/forms" className="hover:underline">{t("heading")}</Link>
      </nav>
      <div className="space-y-2">
        <div className="flex flex-wrap items-center gap-3">
          <h1 dir="auto" className="text-2xl font-bold tracking-tight">{form.name}</h1>
          <Badge variant="outline">{statusText(formStatusLabelKey(form.status))}</Badge>
        </div>
        {form.description && <p dir="auto" className="whitespace-pre-line text-sm text-muted-foreground">{form.description}</p>}
      </div>

      {/* The section, its Remove buttons and the add-field form are translated in the browser too, with their
          errors (`readingForms.errors.*`). */}
      <ClientMessages namespaces={["readingForms", "fieldType"]}>
        <FormFieldsSection
          fields={form.fields}
          {...(editing
            ? {
                removeAction: removeFieldAction,
                hidden,
                addForm: <AddFieldForm action={addFieldAction} workspaceId={form.workspaceId} formId={form.id} />,
              }
            : {})}
        />

        {editing && (
          <section aria-labelledby="publish-heading" className="space-y-2">
            <h2 id="publish-heading" className="text-base font-semibold">{t("publish.heading")}</h2>
            <p className="text-sm text-muted-foreground">{t("publish.body")}</p>
            <FormActionButton action={publishFormAction} hidden={hidden}>{t("publish.button")}</FormActionButton>
          </section>
        )}
        {form.canChange && form.status === "published" && (
          <section aria-labelledby="archive-heading" className="space-y-2">
            <h2 id="archive-heading" className="text-base font-semibold">{t("archive.heading")}</h2>
            <p className="text-sm text-muted-foreground">{t("archive.body")}</p>
            <FormActionButton action={archiveFormAction} hidden={hidden} variant="outline">{t("archive.button")}</FormActionButton>
          </section>
        )}
      </ClientMessages>
    </AppFrame>
  );
}
