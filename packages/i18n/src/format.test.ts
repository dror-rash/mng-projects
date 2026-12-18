import { describe, expect, it } from "vitest";

import { formatDateTime, formatDay, formatDayLong, formatDayShort, formatNumber } from "./format";

// Dates are formatted in UTC (ADR-0007 pending, task 041): the calendar day never moves with the server's
// time zone. The English forms are the ones the dashboard prints today, so no English page changes.

// Just after and just before midnight UTC: both are still 18 November in UTC.
const earlyOnThe18th = new Date("2026-11-18T00:05:00Z");
const lateOnThe18th = new Date("2026-11-18T23:55:00Z");

describe("formatDay", () => {
  it("writes the day as day.month.year in Hebrew", () => {
    expect(formatDay("2026-11-18", "he")).toBe("18.11.2026");
  });

  it("writes the day as today's medium date in English", () => {
    expect(formatDay("2026-11-18", "en")).toBe("Nov 18, 2026");
  });

  it("pads the day and month to two digits in Hebrew", () => {
    expect(formatDay("2026-01-05", "he")).toBe("05.01.2026");
    expect(formatDay("2026-01-05", "en")).toBe("Jan 5, 2026");
  });

  it("gives the same day from a Date near midnight UTC", () => {
    for (const date of [earlyOnThe18th, lateOnThe18th]) {
      expect(formatDay(date, "he")).toBe("18.11.2026");
      expect(formatDay(date, "en")).toBe("Nov 18, 2026");
    }
  });
});

describe("formatDayShort", () => {
  it("leaves the year out: day.month in Hebrew, month and day in English", () => {
    expect(formatDayShort("2026-11-18", "he")).toBe("18.11");
    expect(formatDayShort("2026-11-18", "en")).toBe("Nov 18");
  });

  it("pads the day and month to two digits in Hebrew", () => {
    expect(formatDayShort("2026-01-05", "he")).toBe("05.01");
    expect(formatDayShort("2026-01-05", "en")).toBe("Jan 5");
  });

  it("gives the same day from a Date near midnight UTC", () => {
    for (const date of [earlyOnThe18th, lateOnThe18th]) {
      expect(formatDayShort(date, "he")).toBe("18.11");
      expect(formatDayShort(date, "en")).toBe("Nov 18");
    }
  });
});

describe("formatDayLong", () => {
  it("spells the month out for headings", () => {
    expect(formatDayLong("2026-11-18", "he")).toBe("18 בנובמבר 2026");
    expect(formatDayLong("2026-11-18", "en")).toBe("November 18, 2026");
  });

  it("gives the same day from a Date near midnight UTC", () => {
    for (const date of [earlyOnThe18th, lateOnThe18th]) {
      expect(formatDayLong(date, "he")).toBe("18 בנובמבר 2026");
      expect(formatDayLong(date, "en")).toBe("November 18, 2026");
    }
  });
});

describe("formatDateTime", () => {
  const afternoon = new Date("2026-11-18T14:05:00Z");

  it("writes a stamp with a 24-hour time in Hebrew", () => {
    expect(formatDateTime(afternoon, "he")).toBe("18.11.2026, 14:05");
  });

  it("writes a stamp as today's medium date and short time in English", () => {
    expect(formatDateTime(afternoon, "en")).toBe("Nov 18, 2026, 2:05 PM");
  });

  it("keeps the UTC day and time for a stamp near midnight UTC", () => {
    expect(formatDateTime(lateOnThe18th, "he")).toBe("18.11.2026, 23:55");
    expect(formatDateTime(lateOnThe18th, "en")).toBe("Nov 18, 2026, 11:55 PM");
    expect(formatDateTime(earlyOnThe18th, "he")).toBe("18.11.2026, 00:05");
    expect(formatDateTime(earlyOnThe18th, "en")).toBe("Nov 18, 2026, 12:05 AM");
  });

  it("reads a calendar date string as midnight UTC", () => {
    expect(formatDateTime("2026-11-18", "he")).toBe("18.11.2026, 00:00");
    expect(formatDateTime("2026-11-18", "en")).toBe("Nov 18, 2026, 12:00 AM");
  });
});

describe("formatNumber", () => {
  it("groups thousands in both languages", () => {
    expect(formatNumber(1234567, "he")).toBe("1,234,567");
    expect(formatNumber(1234567, "en")).toBe("1,234,567");
  });

  it("keeps small counts, zero and decimals as they are", () => {
    for (const locale of ["he", "en"] as const) {
      expect(formatNumber(0, locale)).toBe("0");
      expect(formatNumber(42, locale)).toBe("42");
      expect(formatNumber(1234.5, locale)).toBe("1,234.5");
    }
  });

  it("without options, keeps Intl's defaults: grouped, at most 3 decimals (task 142)", () => {
    for (const locale of ["he", "en"] as const) {
      expect(formatNumber(12345, locale)).toBe("12,345");
      expect(formatNumber(0.12345678, locale)).toBe("0.123");
    }
  });

  it("with every decimal, keeps each digit the number has and never writes an exponent", () => {
    for (const locale of ["he", "en"] as const) {
      expect(formatNumber(0.12345678, locale, { fractionDigits: "all" })).toBe("0.12345678");
      expect(formatNumber(0.1 + 0.2, locale, { fractionDigits: "all" })).toBe("0.30000000000000004");
      expect(formatNumber(1e-7, locale, { fractionDigits: "all" })).toBe("0.0000001");
      expect(formatNumber(12345.5, locale, { fractionDigits: "all" })).toBe("12,345.5");
      expect(formatNumber(12345, locale, { fractionDigits: "all" })).toBe("12,345");
    }
  });

  it("with a fixed number of decimals, keeps trailing zeros", () => {
    for (const locale of ["he", "en"] as const) {
      expect(formatNumber(1, locale, { fractionDigits: 1 })).toBe("1.0");
      expect(formatNumber(1.25, locale, { fractionDigits: 0 })).toBe("1");
    }
  });

  it("without grouping, writes the digits together", () => {
    for (const locale of ["he", "en"] as const) {
      expect(formatNumber(1023, locale, { grouping: false })).toBe("1023");
      expect(formatNumber(1024, locale, { fractionDigits: 0, grouping: false })).toBe("1024");
    }
  });

  it("starts a Hebrew negative number with a left-to-right mark", () => {
    expect(formatNumber(-5, "he")).toBe("\u200E-5");
    expect(formatNumber(-5, "he", { fractionDigits: "all" })).toBe("\u200E-5");
    expect(formatNumber(-5, "en")).toBe("-5");
  });

  it("keeps a formatter per locale and options, so one call's options don't leak into the next", () => {
    expect(formatNumber(0.12345678, "en", { fractionDigits: "all" })).toBe("0.12345678");
    expect(formatNumber(0.12345678, "en")).toBe("0.123");
    expect(formatNumber(1023.5, "en", { fractionDigits: 1, grouping: false })).toBe("1023.5");
    expect(formatNumber(1023.5, "en")).toBe("1,023.5");
    expect(formatNumber(1023.5, "en", { fractionDigits: 1, grouping: false })).toBe("1023.5");
  });
});

describe("date strings", () => {
  it("reads a UTC timestamp string like the Date it names", () => {
    expect(formatDateTime("2026-11-18T14:05:00Z", "he")).toBe("18.11.2026, 14:05");
    expect(formatDay("2026-11-18T23:55:00.000Z", "en")).toBe("Nov 18, 2026");
  });

  it("refuses a string that isn't a calendar day or a UTC timestamp, so no server time zone can creep in", () => {
    for (const value of ["2026-11-18T14:05:00", "11/18/2026", "18.11.2026", "2026-1-5", "", "tomorrow"]) {
      expect(() => formatDay(value, "en")).toThrow(RangeError);
    }
  });
});
