import { cleanText } from "@/features/forms/clean-text";

/** Longest partner name; the input uses it as `maxLength`, the server enforces it. */
export const PARTNER_NAME_MAX_LENGTH = 100;

/** `error` is a key in the catalogue (ADR-0011), filled in with `values`: the form translates it. */
export function parsePartnerName(
  value: FormDataEntryValue | null,
): { ok: true; name: string } | { ok: false; field: "name"; error: string; values?: { max: number } } {
  const name = cleanText(value);
  if (!name) return { ok: false, field: "name", error: "partnerForm.errors.nameRequired" };
  if (name.length > PARTNER_NAME_MAX_LENGTH) {
    return { ok: false, field: "name", error: "partnerForm.errors.nameTooLong", values: { max: PARTNER_NAME_MAX_LENGTH } };
  }
  return { ok: true, name };
}
