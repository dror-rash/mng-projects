type Values = Record<string, string | number>;
/** The part of next-intl's translator `translateError` uses (root namespace). */
export type ErrorTranslator = { (key: string, values?: Values): string; has(key: string): boolean };

const LOOKS_LIKE_KEY = /^[a-z]\w*(\.\w+)+$/;

/**
 * A form error in the page's language (ADR-0011): a catalogue key is translated with its values; anything else
 * shows as it is. A key the page's messages don't have (its namespace wasn't passed to `ClientMessages`) also
 * shows as it is, and is logged outside production so it doesn't reach a page unnoticed.
 */
export function translateError(t: ErrorTranslator, error: string | undefined, values?: Values): string | undefined {
  if (!error) return error;
  if (t.has(error)) return t(error, values);
  if (process.env.NODE_ENV !== "production" && LOOKS_LIKE_KEY.test(error)) {
    console.error(`Form error key "${error}" is not in the page's messages: pass its namespace to ClientMessages.`);
  }
  return error;
}
