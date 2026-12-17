import { cleanText } from "@/features/forms/clean-text";

/** `error` is a key in the catalogue (ADR-0011): the form translates it. */
type Result = { ok: true; value: { body: string } } | { ok: false; field: string; error: string };

export function parseNoteInput(formData: FormData): Result {
  const body = cleanText(formData.get("body"));
  if (!body) return { ok: false, field: "body", error: "noteForm.errors.bodyRequired" };
  return { ok: true, value: { body } };
}
