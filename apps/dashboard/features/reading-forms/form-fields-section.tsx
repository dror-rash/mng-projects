import { Card, CardContent, CardHeader, CardTitle } from "@repo/ui/card";
import { Table, TableBody, TableCaption, TableCell, TableHead, TableHeader, TableRow } from "@repo/ui/table";
import { useTranslations } from "next-intl";
import type { ReactNode } from "react";

import { type FormAction, FormActionButton } from "./form-action-button";
import { fieldTypeLabelKey } from "./field-type";

export type FormFieldRow = {
  id: string;
  label: string;
  type: string;
  required: boolean;
  unit: string | null;
  options: string[] | null;
};

/**
 * A reading form's fields, in order (task 060): each label is its row's header. On a draft, admins get a
 * Remove button per field (posting `hidden` and the field's id to `removeAction`) and the `addForm` below;
 * without `removeAction` (auditors, a published form) it is read-only. The page passes the action and the
 * form, so this stays free of server code. Its own text from the `readingForms` and `fieldType` messages; labels,
 * units and options as the admin typed them (ADR-0011, task 100).
 */
export function FormFieldsSection({
  fields,
  removeAction,
  hidden = {},
  addForm,
}: {
  fields: FormFieldRow[];
  removeAction?: FormAction;
  hidden?: Record<string, string>;
  addForm?: ReactNode;
}) {
  const t = useTranslations("readingForms.fields");
  const typeText = useTranslations("fieldType");
  return (
    <section aria-labelledby="fields-heading">
      <Card>
        <CardHeader>
          <CardTitle id="fields-heading" className="text-base">{t("heading")}</CardTitle>
        </CardHeader>
        <CardContent className="space-y-6">
          {fields.length === 0 ? (
            <p className="text-sm text-muted-foreground">{t("empty")}</p>
          ) : (
            <Table>
              <TableCaption className="sr-only">{t("heading")}</TableCaption>
              <TableHeader>
                <TableRow>
                  <TableHead>{t("field")}</TableHead>
                  <TableHead>{t("type")}</TableHead>
                  <TableHead>{t("unit")}</TableHead>
                  <TableHead>{t("options")}</TableHead>
                  <TableHead>{t("required")}</TableHead>
                  {removeAction && <TableHead><span className="sr-only">{t("actions")}</span></TableHead>}
                </TableRow>
              </TableHeader>
              <TableBody>
                {fields.map((field) => (
                  <TableRow key={field.id}>
                    <TableHead scope="row"><span dir="auto">{field.label}</span></TableHead>
                    <TableCell>{typeText(fieldTypeLabelKey(field.type))}</TableCell>
                    <TableCell dir="auto">{field.unit ?? ""}</TableCell>
                    <TableCell dir="auto">{field.options?.join(", ") ?? ""}</TableCell>
                    <TableCell>{field.required ? t("required") : t("optional")}</TableCell>
                    {removeAction && (
                      <TableCell className="text-end">
                        <FormActionButton action={removeAction} hidden={{ ...hidden, fieldId: field.id }} variant="ghost" size="sm">
                          {t.rich("remove", { label: field.label, hidden: (chunks) => <span className="sr-only">{chunks}</span> })}
                        </FormActionButton>
                      </TableCell>
                    )}
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
          {addForm && (
            <div className="space-y-2 border-t pt-4">
              <h3 className="text-sm font-medium">{t("addHeading")}</h3>
              {addForm}
            </div>
          )}
        </CardContent>
      </Card>
    </section>
  );
}
