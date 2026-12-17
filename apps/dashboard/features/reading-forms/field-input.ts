import { cleanText } from "@/features/forms/clean-text";

import { type FieldType, parseFieldType } from "./field-type";

/** A refused field: `error` is a `readingForms.errors` message key, `values` fill its placeholders (ADR-0011). */
type Invalid = { ok: false; field: string; error: string; values?: Record<string, number> };

export type FormInput = { name: string; description: string | null };

export type FieldInput = {
  label: string;
  type: FieldType;
  required: boolean;
  /** Number fields only. */
  unit: string | null;
  /** Choice fields only: two or more, in the order given. */
  options: string[] | null;
};

export const MAX = { name: 200, description: 2000, label: 200, unit: 50, option: 200, options: 50 };

/** The new-form form: a name (required) and a description. */
export function parseFormInput(formData: FormData): { ok: true; value: FormInput } | Invalid {
  const name = cleanText(formData.get("name"));
  if (!name) return { ok: false, field: "name", error: "readingForms.errors.nameRequired" };
  if (name.length > MAX.name) return { ok: false, field: "name", error: "readingForms.errors.nameTooLong", values: { max: MAX.name } };
  const description = cleanText(formData.get("description"));
  if (description.length > MAX.description) {
    return { ok: false, field: "description", error: "readingForms.errors.descriptionTooLong", values: { max: MAX.description } };
  }
  return { ok: true, value: { name, description: description || null } };
}

/** A choice's options: one per line, trimmed, without blank lines or repeats. */
function optionLines(value: FormDataEntryValue | null): string[] {
  const lines = String(value ?? "")
    .split(/\r?\n/)
    .map((line) => cleanText(line))
    .filter(Boolean);
  return [...new Set(lines)];
}

/**
 * The add-field form: a label, a type, Required, a unit (kept only on number fields) and options (only on
 * choice fields, at least two).
 */
export function parseFieldInput(formData: FormData): { ok: true; value: FieldInput } | Invalid {
  const label = cleanText(formData.get("label"));
  if (!label) return { ok: false, field: "label", error: "readingForms.errors.labelRequired" };
  if (label.length > MAX.label) return { ok: false, field: "label", error: "readingForms.errors.labelTooLong", values: { max: MAX.label } };
  const type = parseFieldType(formData.get("type"));
  if (!type) return { ok: false, field: "type", error: "readingForms.errors.chooseType" };

  let unit: string | null = null;
  if (type === "number") {
    unit = cleanText(formData.get("unit")) || null;
    if (unit && unit.length > MAX.unit) return { ok: false, field: "unit", error: "readingForms.errors.unitTooLong", values: { max: MAX.unit } };
  }

  let options: string[] | null = null;
  if (type === "choice") {
    options = optionLines(formData.get("options"));
    if (options.length < 2) return { ok: false, field: "options", error: "readingForms.errors.twoOptions" };
    if (options.length > MAX.options) return { ok: false, field: "options", error: "readingForms.errors.tooManyOptions", values: { max: MAX.options } };
    if (options.some((option) => option.length > MAX.option)) {
      return { ok: false, field: "options", error: "readingForms.errors.optionTooLong", values: { max: MAX.option } };
    }
  }

  return { ok: true, value: { label, type, required: formData.get("required") === "on", unit, options } };
}
