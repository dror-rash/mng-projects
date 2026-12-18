import { describe, expect, it } from "vitest";

import en from "../../messages/en.json";
import he from "../../messages/he.json";

import { fieldInputName, isFilledIn, parseReadingValues, type ReadingField, readingValueShown, YES_NO } from "./reading-values";

const voltage: ReadingField = { id: "f1", label: "Voltage", type: "number", required: true, unit: "V", options: null };
const trips: ReadingField = { id: "f2", label: "Breaker trips", type: "yes_no", required: false, unit: null, options: null };
const condition: ReadingField = {
  id: "f3",
  label: "Cable condition",
  type: "choice",
  required: false,
  unit: null,
  options: ["Good", "Worn", "Damaged"],
};
const remarks: ReadingField = { id: "f4", label: "Remarks", type: "text", required: false, unit: null, options: null };
const checkedOn: ReadingField = { id: "f5", label: "Checked on", type: "date", required: false, unit: null, options: null };
const fields = [voltage, trips, condition, remarks, checkedOn];

function form(values: Record<string, string>) {
  const data = new FormData();
  for (const [id, value] of Object.entries(values)) data.set(fieldInputName(id), value);
  return data;
}

describe("parseReadingValues", () => {
  it("reads each type into its stored value, keyed by field id", () => {
    const result = parseReadingValues(
      form({ f1: " 230.5 ", f2: "yes", f3: "Worn", f4: "  Looks fine ", f5: "2026-11-02" }),
      fields,
    );
    expect(result).toEqual({ ok: true, value: { f1: 230.5, f2: true, f3: "Worn", f4: "Looks fine", f5: "2026-11-02" } });
  });

  it("reads No as false", () => {
    expect(parseReadingValues(form({ f1: "1", f2: "no" }), fields)).toEqual({ ok: true, value: { f1: 1, f2: false } });
  });

  it("leaves out optional fields left empty, or not sent at all", () => {
    expect(parseReadingValues(form({ f1: "-4", f3: "", f4: "   " }), fields)).toEqual({ ok: true, value: { f1: -4 } });
  });

  it("refuses a required field left empty, on that field", () => {
    expect(parseReadingValues(form({ f1: "  ", f3: "Worn" }), fields)).toEqual({
      ok: false,
      field: fieldInputName("f1"),
      error: "readingForm.errors.required",
      values: { label: "Voltage" },
    });
    expect(parseReadingValues(form({}), fields)).toMatchObject({ ok: false, error: "readingForm.errors.required" });
  });

  it("refuses something that isn't a number", () => {
    for (const value of ["abc", "12abc", "1,5", "Infinity", "0x10", "1e999"]) {
      expect(parseReadingValues(form({ f1: value }), fields)).toEqual({
        ok: false,
        field: fieldInputName("f1"),
        error: "readingForm.errors.notANumber",
        values: { label: "Voltage" },
      });
    }
  });

  it("refuses a choice that isn't one of the options", () => {
    expect(parseReadingValues(form({ f1: "1", f3: "Rusty" }), fields)).toEqual({
      ok: false,
      field: fieldInputName("f3"),
      error: "readingForm.errors.chooseFromList",
      values: { label: "Cable condition" },
    });
  });

  it("refuses a Yes/no answer other than Yes or No", () => {
    expect(parseReadingValues(form({ f1: "1", f2: "maybe" }), fields)).toEqual({
      ok: false,
      field: fieldInputName("f2"),
      error: "readingForm.errors.chooseYesNo",
      values: { label: "Breaker trips" },
    });
  });

  it("refuses a date that isn't a calendar day", () => {
    for (const value of ["2026-02-30", "02/11/2026", "tomorrow"]) {
      expect(parseReadingValues(form({ f1: "1", f5: value }), fields)).toEqual({
        ok: false,
        field: fieldInputName("f5"),
        error: "readingForm.errors.notADate",
        values: { label: "Checked on" },
      });
    }
  });

  it("refuses text longer than the limit", () => {
    expect(parseReadingValues(form({ f1: "1", f4: "x".repeat(5001) }), fields)).toEqual({
      ok: false,
      field: fieldInputName("f4"),
      error: "readingForm.errors.tooLong",
      values: { label: "Remarks", max: 5000 },
    });
  });

  it("ignores values for fields the version doesn't have", () => {
    expect(parseReadingValues(form({ f1: "1", other: "x" }), fields)).toEqual({ ok: true, value: { f1: 1 } });
  });

  it("treats a field of a type it doesn't know as text", () => {
    const odd: ReadingField = { id: "f9", label: "Odd", type: "photo", required: false, unit: null, options: null };
    expect(parseReadingValues(form({ f9: " a " }), [odd])).toEqual({ ok: true, value: { f9: "a" } });
  });
});

describe("readingValueShown", () => {
  it("shows a number with its unit, or alone", () => {
    expect(readingValueShown(voltage, 230, "en")).toEqual({ text: "230 V" });
    expect(readingValueShown({ ...voltage, unit: null }, 4.5, "en")).toEqual({ text: "4.5" });
  });

  it("groups a number by the language, then the unit as typed (task 142)", () => {
    for (const locale of ["en", "he"] as const) {
      expect(readingValueShown(voltage, 12345, locale)).toEqual({ text: "12,345 V" });
      expect(readingValueShown(voltage, 230, locale)).toEqual({ text: "230 V" });
      expect(readingValueShown({ ...voltage, unit: "kWh" }, 12345.5, locale)).toEqual({ text: "12,345.5 kWh" });
      expect(readingValueShown({ ...voltage, unit: "וולט" }, 230, locale)).toEqual({ text: "230 וולט" });
    }
  });

  it("never rounds a number: every digit stored is shown", () => {
    for (const locale of ["en", "he"] as const) {
      expect(readingValueShown({ ...voltage, unit: null }, 0.12345678, locale)).toEqual({ text: "0.12345678" });
      expect(readingValueShown({ ...voltage, unit: null }, 4.5, locale)).toEqual({ text: "4.5" });
    }
  });

  it("writes a negative number the way the language does", () => {
    expect(readingValueShown(voltage, -5, "en")).toEqual({ text: "-5 V" });
    expect(readingValueShown(voltage, -5, "he")).toEqual({ text: "\u200E-5 V" });
  });

  it("shows Yes/no by its message key, and choices, text and dates as text", () => {
    expect(readingValueShown(trips, true, "en")).toEqual({ key: "yes" });
    expect(readingValueShown(trips, false, "en")).toEqual({ key: "no" });
    expect(readingValueShown(condition, "Worn", "en")).toEqual({ text: "Worn" });
    expect(readingValueShown(remarks, "Looks fine", "en")).toEqual({ text: "Looks fine" });
    expect(readingValueShown(checkedOn, "2026-11-02", "en")).toEqual({ text: "Nov 2, 2026" });
  });

  it("writes a date as day.month.year in Hebrew", () => {
    expect(readingValueShown(checkedOn, "2026-11-02", "he")).toEqual({ text: "02.11.2026" });
  });

  it("shows an empty field as not filled in", () => {
    for (const field of fields) {
      expect(readingValueShown(field, undefined, "en")).toEqual({ key: "notFilledIn" });
      expect(readingValueShown(field, null, "en")).toEqual({ key: "notFilledIn" });
    }
  });

  it("shows a stored value of an unexpected shape as text", () => {
    expect(readingValueShown(voltage, "230", "en")).toEqual({ text: "230" });
    expect(readingValueShown(checkedOn, "not a date", "en")).toEqual({ text: "not a date" });
  });
});

describe("YES_NO and the reading's words", () => {
  it("are in both catalogues", () => {
    expect(YES_NO.map((option) => en.readings[option.labelKey])).toEqual(["Yes", "No"]);
    expect(YES_NO.map((option) => he.readings[option.labelKey])).toEqual(["כן", "לא"]);
    expect([en.readings.notFilledIn, he.readings.notFilledIn]).toEqual(["Not filled in", "לא מולא"]);
  });
});

describe("isFilledIn", () => {
  it("counts a missing, null or empty stored value as not filled in", () => {
    for (const value of [undefined, null, ""]) expect(isFilledIn(value)).toBe(false);
  });

  it("counts any other value as filled in, false and 0 included", () => {
    for (const value of [0, false, "Worn", 230, true]) expect(isFilledIn(value)).toBe(true);
  });
});
