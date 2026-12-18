import { formatNumber, type Locale } from "@repo/i18n";

import { cleanText } from "@/features/forms/clean-text";
import { parseFieldType } from "@/features/reading-forms/field-type";
import { formatDueDate, parseDueDate } from "@/features/tasks/due-dates";

// A reading's values (task 061, ADR-0008): checked here against the fields of the form version it is filled
// against, and stored as `jsonb` keyed by field id: a number, text, true/false (Yes/no), one of the options
// (Choice) or a "YYYY-MM-DD" day (Date). An optional field left empty isn't stored.

/** A field of the form version a reading is filled against (task 060's `form_field`). */
export type ReadingField = {
  id: string;
  label: string;
  type: string;
  required: boolean;
  unit: string | null;
  options: string[] | null;
};

/** A reading's stored values (`form_submission.values`), keyed by field id. */
export type ReadingValues = Record<string, number | string | boolean>;

/** A Yes/no field's two answers: as posted, their `readings` message key, and as stored. */
export const YES_NO = [
  { value: "yes", labelKey: "yes", stored: true },
  { value: "no", labelKey: "no", stored: false },
] as const;

export const MAX_TEXT = 5000;

/** A plain decimal number (no hex, no "Infinity"), as a number input sends it. */
const NUMBER = /^[-+]?(\d+\.?\d*|\.\d+)([eE][-+]?\d+)?$/;

/** The name of a field's input on the reading form. */
export function fieldInputName(fieldId: string): string {
  return `field-${fieldId}`;
}

/** Errors are `readingForm.errors` message keys; `values` fill their placeholders: the field's label as typed (ADR-0011). */
type Values = Record<string, string | number>;
type Invalid = { ok: false; field: string; error: string; values: Values };

/** One field's posted value: its stored value, `null` when left empty, or the error to show on it. */
function parseValue(field: ReadingField, raw: FormDataEntryValue | null): { value: number | string | boolean | null } | { error: string; values: Values } {
  const text = cleanText(raw);
  if (!text) return { value: null };
  switch (parseFieldType(field.type)) {
    case "number": {
      const n = Number(text);
      return NUMBER.test(text) && Number.isFinite(n) ? { value: n } : { error: "readingForm.errors.notANumber", values: { label: field.label } };
    }
    case "yes_no": {
      const answer = YES_NO.find((option) => option.value === text);
      return answer ? { value: answer.stored } : { error: "readingForm.errors.chooseYesNo", values: { label: field.label } };
    }
    case "choice":
      return field.options?.includes(text) ? { value: text } : { error: "readingForm.errors.chooseFromList", values: { label: field.label } };
    case "date": {
      const day = parseDueDate(text);
      return day.ok && day.value ? { value: day.value } : { error: "readingForm.errors.notADate", values: { label: field.label } };
    }
    default:
      return text.length > MAX_TEXT ? { error: "readingForm.errors.tooLong", values: { label: field.label, max: MAX_TEXT } } : { value: text };
  }
}

/**
 * The reading form's values for `fields`, in their order; the first error is on its field's input. Posted
 * values for other fields are ignored.
 */
export function parseReadingValues(formData: FormData, fields: ReadingField[]): { ok: true; value: ReadingValues } | Invalid {
  const values: ReadingValues = {};
  for (const field of fields) {
    const name = fieldInputName(field.id);
    const parsed = parseValue(field, formData.get(name));
    if ("error" in parsed) return { ok: false, field: name, ...parsed };
    if (parsed.value === null) {
      if (field.required) return { ok: false, field: name, error: "readingForm.errors.required", values: { label: field.label } };
      continue;
    }
    values[field.id] = parsed.value;
  }
  return { ok: true, value: values };
}

/** Whether a stored value counts as filled in (`readingValueShown` shows the rest as "Not filled in"). */
export function isFilledIn(value: unknown): boolean {
  return value !== undefined && value !== null && value !== "";
}

/** The `readings` message keys a value can show as. */
export type ReadingValueKey = "notFilledIn" | (typeof YES_NO)[number]["labelKey"];

/**
 * How a stored value shows on a reading: text as stored ("230 V", "12,345 V" and "Nov 2, 2026" in `locale`, "Worn"), or a
 * `readings` message key for the caller to translate (Yes, No, Not filled in; ADR-0011).
 */
export function readingValueShown(field: ReadingField, value: unknown, locale: Locale): { key: ReadingValueKey } | { text: string } {
  if (!isFilledIn(value)) return { key: "notFilledIn" };
  const type = parseFieldType(field.type);
  if (type === "number" && typeof value === "number") {
    // Grouped by the language, never rounded (task 142); the unit as typed. The page shows it in `dir="auto"`.
    const number = formatNumber(value, locale, { fractionDigits: "all" });
    return { text: field.unit ? `${number} ${field.unit}` : number };
  }
  if (type === "yes_no" && typeof value === "boolean") return { key: YES_NO.find((option) => option.stored === value)!.labelKey };
  if (type === "date" && typeof value === "string") {
    const day = parseDueDate(value);
    if (day.ok && day.value) return { text: formatDueDate(day.value, locale) };
  }
  return { text: String(value) };
}
