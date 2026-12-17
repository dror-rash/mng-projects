"use client";

import { Button } from "@repo/ui/button";
import { FieldError } from "@repo/ui/field-error";
import { Input } from "@repo/ui/input";
import { NativeSelect } from "@repo/ui/native-select";
import Link from "next/link";
import { useTranslations } from "next-intl";
import { useActionState, useState } from "react";

import type { FormState } from "@/features/forms/form-state";
import { useErrorText } from "@/features/forms/use-error-text";
import { parseFieldType } from "@/features/reading-forms/field-type";

import { fieldInputName, type ReadingField, YES_NO } from "./reading-values";

type Action = (prev: FormState, formData: FormData) => Promise<FormState>;

/**
 * Fill in a reading (task 061): one input per field of the form version, in order. Number → a number input with
 * its unit, Text → a text box, Yes/no → Yes and No radios, Choice → a select, Date → a date input. The reading's
 * id is made here, once per form, so sending it again records one reading. The page passes the action, so this
 * stays free of server code. No `required` attributes: the server checks and shows the error on the field. Text
 * from the `readingForm` and `readings` messages; the page wraps it in `ClientMessages` with both (task 100).
 * Labels and options are shown as the admin typed them.
 */
export function ReadingForm({
  action,
  projectId,
  visitId,
  versionId,
  fields,
  cancelHref,
}: {
  action: Action;
  projectId: string;
  visitId: string;
  versionId: string;
  fields: ReadingField[];
  cancelHref: string;
}) {
  const [state, formAction, pending] = useActionState<FormState, FormData>(action, {});
  const [readingId] = useState(() => crypto.randomUUID());
  const t = useTranslations("readingForm");
  const shown = useErrorText()(state.error, state.errorValues);

  return (
    <form action={formAction} className="space-y-5">
      <input type="hidden" name="projectId" value={projectId} />
      <input type="hidden" name="visitId" value={visitId} />
      <input type="hidden" name="versionId" value={versionId} />
      <input type="hidden" name="readingId" value={readingId} />
      {fields.map((field) => (
        <ReadingInput key={field.id} field={field} state={state} error={state.field === fieldInputName(field.id) ? shown : undefined} />
      ))}
      {shown && !state.field && <FieldError id="reading-error" message={shown} />}
      <div className="flex gap-2">
        <Button type="submit" disabled={pending}>{t("save")}</Button>
        <Button asChild variant="ghost">
          <Link href={cancelHref}>{t("cancel")}</Link>
        </Button>
      </div>
    </form>
  );
}

/** One field's input, its "Required" note and its error (translated). Inputs are keyed on their value: React resets the form after each submit. */
function ReadingInput({ field, state, error }: { field: ReadingField; state: FormState; error: string | undefined }) {
  const t = useTranslations("readingForm");
  const values = useTranslations("readings");
  const name = fieldInputName(field.id);
  const id = `reading-${field.id}`;
  const value = state.values?.[name] ?? "";
  const errorId = `${id}-error`;
  const describedBy = [field.required ? `${id}-required` : null, error ? errorId : null].filter(Boolean).join(" ") || undefined;
  const invalid = error ? true : undefined;
  const required = field.required ? (
    <span id={`${id}-required`} className="text-xs text-muted-foreground">{t("required")}</span>
  ) : null;

  if (parseFieldType(field.type) === "yes_no") {
    return (
      <fieldset className="space-y-2" aria-describedby={describedBy} aria-invalid={invalid}>
        <legend dir="auto" className="text-sm font-medium">{field.label}</legend>
        <div key={value} className="flex gap-6">
          {YES_NO.map((option) => (
            <div key={option.value} className="flex items-center gap-2 text-sm">
              <input
                type="radio"
                id={`${id}-${option.value}`}
                name={name}
                value={option.value}
                defaultChecked={value === option.value}
                className="size-4"
              />
              <label htmlFor={`${id}-${option.value}`}>{values(option.labelKey)}</label>
            </div>
          ))}
        </div>
        {required}
        <FieldError id={errorId} message={error} />
      </fieldset>
    );
  }

  const common = { id, name, defaultValue: value, "aria-invalid": invalid, "aria-describedby": describedBy };
  let input;
  switch (parseFieldType(field.type)) {
    case "number":
      input = (
        <div className="flex items-center gap-2">
          <Input key={value} type="number" step="any" inputMode="decimal" {...common} />
          {field.unit && <span className="text-sm text-muted-foreground">{field.unit}</span>}
        </div>
      );
      break;
    case "choice":
      input = (
        <NativeSelect key={value} {...common}>
          <option value="">{values("notFilledIn")}</option>
          {(field.options ?? []).map((option) => (
            <option key={option} value={option} dir="auto">{option}</option>
          ))}
        </NativeSelect>
      );
      break;
    case "date":
      input = <Input key={value} type="date" {...common} />;
      break;
    default:
      input = <Input key={value} type="text" {...common} />;
  }
  return (
    <div className="space-y-1">
      <label htmlFor={id} dir="auto" className="text-sm font-medium">{field.label}</label>
      {input}
      {required}
      <FieldError id={errorId} message={error} />
    </div>
  );
}
