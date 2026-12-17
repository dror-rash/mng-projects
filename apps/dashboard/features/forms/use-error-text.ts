"use client";

import { useTranslations } from "next-intl";

/**
 * A form error in the page's language: server actions and parsers return catalogue keys
 * (`projectForm.errors.nameRequired`, ADR-0011) and the client island translates them. The island's
 * `ClientMessages` must include the key's namespace; anything that isn't a key shows as it is.
 */
export function useErrorText() {
  const t = useTranslations();
  return (error: string | undefined) => (error && t.has(error) ? t(error) : error);
}
