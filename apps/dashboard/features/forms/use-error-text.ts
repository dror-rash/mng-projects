"use client";

import { useTranslations } from "next-intl";

import { translateError } from "./error-text";

/**
 * A form error in the page's language: server actions and parsers return catalogue keys
 * (`projectForm.errors.nameRequired`, ADR-0011) and the client island translates them, with the state's
 * `errorValues` for the message's placeholders. The island's `ClientMessages` must include the key's
 * namespace; anything that isn't a key shows as it is (see `translateError`).
 */
export function useErrorText() {
  const t = useTranslations();
  return (error: string | undefined, values?: Record<string, string | number>) => translateError(t, error, values);
}
