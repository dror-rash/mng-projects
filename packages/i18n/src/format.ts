import type { Locale } from "./locale";

// Dates and numbers by language (task 136, ADR-0011). Always in UTC (ADR-0007 pending, task 041): a calendar
// day never moves with the server's time zone. English keeps the forms the dashboard printed before, so no
// English page changes. Hebrew can't use `dateStyle`: it prints "5.1.2026" and "0:05", so it spells out
// two-digit day and month and a 24-hour clock.

const TAGS: Record<Locale, string> = { en: "en-US", he: "he-IL" };

type DateStyle = "day" | "dayShort" | "dayLong" | "dateTime";

const DATE_OPTIONS: Record<Locale, Record<DateStyle, Intl.DateTimeFormatOptions>> = {
  en: {
    day: { dateStyle: "medium" },
    dayShort: { month: "short", day: "numeric" },
    dayLong: { dateStyle: "long" },
    dateTime: { dateStyle: "medium", timeStyle: "short" },
  },
  he: {
    day: { day: "2-digit", month: "2-digit", year: "numeric" },
    dayShort: { day: "2-digit", month: "2-digit" },
    dayLong: { day: "numeric", month: "long", year: "numeric" },
    dateTime: { day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit", hourCycle: "h23" },
  },
};

// One formatter per locale and style: building an Intl formatter is slow.
const dateFormatters = new Map<string, Intl.DateTimeFormat>();
const numberFormatters = new Map<Locale, Intl.NumberFormat>();

function dateFormatter(locale: Locale, style: DateStyle): Intl.DateTimeFormat {
  const key = `${locale}:${style}`;
  let formatter = dateFormatters.get(key);
  if (!formatter) {
    formatter = new Intl.DateTimeFormat(TAGS[locale], { ...DATE_OPTIONS[locale][style], timeZone: "UTC" });
    dateFormatters.set(key, formatter);
  }
  return formatter;
}

const CALENDAR_DAY = /^\d{4}-\d{2}-\d{2}$/;
const UTC_STAMP = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2}(\.\d+)?)?Z$/;

/**
 * A `Date`; a calendar day "YYYY-MM-DD", read as midnight UTC; or a UTC timestamp ending in "Z". Any other
 * string throws: one without a zone would be read in the server's time zone.
 */
function toDate(value: Date | string): Date {
  if (typeof value !== "string") return value;
  if (CALENDAR_DAY.test(value)) return new Date(`${value}T00:00:00Z`);
  if (UTC_STAMP.test(value)) return new Date(value);
  throw new RangeError(`Not a calendar day or a UTC timestamp: "${value}"`);
}

/** For tables and fields: "18.11.2026" / "Nov 18, 2026". */
export function formatDay(value: Date | string, locale: Locale): string {
  return dateFormatter(locale, "day").format(toDate(value));
}

/** For cards, without the year: "18.11" / "Nov 18". */
export function formatDayShort(value: Date | string, locale: Locale): string {
  return dateFormatter(locale, "dayShort").format(toDate(value));
}

/** For headings, the month spelled out: "18 בנובמבר 2026" / "November 18, 2026". */
export function formatDayLong(value: Date | string, locale: Locale): string {
  return dateFormatter(locale, "dayLong").format(toDate(value));
}

/** For stamps: "18.11.2026, 14:05" / "Nov 18, 2026, 2:05 PM". */
export function formatDateTime(value: Date | string, locale: Locale): string {
  return dateFormatter(locale, "dateTime").format(toDate(value));
}

/** Counts and percentages, grouped the way the language writes them. */
export function formatNumber(value: number, locale: Locale): string {
  let formatter = numberFormatters.get(locale);
  if (!formatter) {
    formatter = new Intl.NumberFormat(TAGS[locale]);
    numberFormatters.set(locale, formatter);
  }
  return formatter.format(value);
}
