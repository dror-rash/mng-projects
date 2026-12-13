"use client";

import { type Locale, LOCALES, localeCookie, localeName } from "@repo/i18n";
import * as React from "react";

import { cn } from "../lib/utils";

type LanguageSwitchProps = {
  /** The language the server rendered with. */
  locale: Locale;
  /** The group's accessible name, translated by the caller (`ui.languageSwitch.label`). */
  label: string;
  /**
   * Saves the choice for the signed-in user (task 095: a server action, which also sets the cookie). The page
   * reloads once it is done; if it fails, this browser still switches.
   */
  save?: (locale: Locale) => Promise<unknown>;
  /** Renders the page again in the new language. A full reload, so every zone and island follows. */
  reload?: () => void;
  className?: string;
};

/**
 * English / עברית (ADR-0011). Each language is named in itself and marked with its `lang`, so anyone finds
 * theirs. Stores the choice in the `locale` cookie every zone reads (and with `save`, for the signed-in user),
 * then reloads: the server sets `<html lang dir>` and picks the messages.
 */
export function LanguageSwitch({ locale, label, save, reload = () => window.location.reload(), className }: LanguageSwitchProps) {
  const name = React.useId();

  async function choose(next: Locale) {
    if (next === locale) return;
    document.cookie = localeCookie(next);
    // Not saved (offline, say): this browser still switches, and the next switch saves again.
    await save?.(next).catch(() => undefined);
    reload();
  }

  return (
    <div role="radiogroup" aria-label={label} className={cn("inline-flex rounded-md border p-0.5", className)}>
      {LOCALES.map((option) => (
        <label key={option} className="relative">
          <input
            type="radio"
            name={name}
            value={option}
            lang={option}
            checked={locale === option}
            onChange={() => void choose(option)}
            // Transparent over its label, so the radio itself takes the click and the focus.
            className="peer absolute inset-0 cursor-pointer appearance-none opacity-0"
          />
          <span
            lang={option}
            className={cn(
              "pointer-events-none block rounded-sm px-2 py-1 text-xs font-medium text-muted-foreground peer-hover:text-foreground peer-focus-visible:ring-2 peer-focus-visible:ring-ring",
              locale === option && "bg-secondary text-secondary-foreground",
            )}
          >
            {localeName(option)}
          </span>
        </label>
      ))}
    </div>
  );
}
