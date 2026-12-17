import { FieldError } from "@repo/ui/field-error";
import { NativeSelect } from "@repo/ui/native-select";
import { useTranslations } from "next-intl";

export type ParentChoice = { id: string; name: string };

/**
 * "Part of": the company this one is a sub-company of, or None (task 053). A company with sub-companies
 * can only be None, and says why. Its text comes from the `customerForm` messages; `error` is already translated.
 */
export function PartOfField({
  name,
  choices,
  locked,
  chosen,
  error,
}: {
  name?: string;
  choices: ParentChoice[];
  locked: boolean;
  chosen: string;
  error?: string;
}) {
  const t = useTranslations("customerForm");
  const describedBy = [locked ? "parentId-hint" : null, error ? "parentId-error" : null].filter(Boolean).join(" ");
  return (
    <div className="space-y-1 sm:col-span-2">
      <label htmlFor="parentId" className="text-sm font-medium">{t("partOf")}</label>
      {/* Keyed on the submitted value: a select only applies defaultValue when it mounts (see project-form). */}
      <NativeSelect
        key={chosen}
        id="parentId"
        name="parentId"
        defaultValue={chosen}
        {...(error ? { "aria-invalid": true } : {})}
        {...(describedBy ? { "aria-describedby": describedBy } : {})}
      >
        <option value="">{t("partOfNone")}</option>
        {choices.map((c) => (
          <option key={c.id} value={c.id}>{c.name}</option>
        ))}
      </NativeSelect>
      {locked ? (
        <p id="parentId-hint" className="text-xs text-muted-foreground">
          {t.rich("partOfLocked", { name: name ?? "", bdi: (chunks) => <bdi>{chunks}</bdi> })}
        </p>
      ) : (
        <p className="text-xs text-muted-foreground">{t("partOfHint")}</p>
      )}
      <FieldError id="parentId-error" message={error} />
    </div>
  );
}
