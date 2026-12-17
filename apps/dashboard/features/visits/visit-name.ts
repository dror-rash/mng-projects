import type { Locale } from "@repo/i18n";

import { noteName } from "@/features/deleted/note-name";
import { type CalendarDate, formatDueDate } from "@/features/tasks/due-dates";

/** The `visits` messages' translator, or the part of it `visitName` uses. */
export type VisitsText = (key: "visitOn", values: { date: string }) => string;

/**
 * How a visit is named in lists (task 058): its notes' first line as typed, or "Visit on <date>" without notes,
 * in `locale` through `t` (the `visits` messages, task 100).
 */
export function visitName(notes: string | null, visitedOn: CalendarDate, locale: Locale, t: VisitsText): string {
  return notes?.trim() ? noteName(notes) : t("visitOn", { date: formatDueDate(visitedOn, locale) });
}
