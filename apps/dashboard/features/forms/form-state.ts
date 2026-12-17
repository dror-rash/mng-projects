/**
 * What a form's server action returns: an error to show, which field it belongs to, and the values to put back.
 * `error` is a catalogue key (ADR-0011), translated by the client with `useErrorText`; `errorValues` fills its
 * ICU placeholders.
 */
export type FormState = {
  error?: string;
  errorValues?: Record<string, string | number>;
  field?: string;
  values?: Record<string, string>;
};

export function invalid(
  error: string,
  formData: FormData,
  field?: string,
  errorValues?: Record<string, string | number>,
): FormState {
  const values: Record<string, string> = {};
  for (const [key, value] of formData) {
    // Next adds its own "$ACTION_…" fields to every server-action submission.
    if (typeof value === "string" && !key.startsWith("$ACTION_")) values[key] = value;
  }
  return { error, ...(errorValues && { errorValues }), ...(field && { field }), values };
}
