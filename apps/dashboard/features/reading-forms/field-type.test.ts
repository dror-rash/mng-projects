import { describe, expect, it } from "vitest";

import en from "../../messages/en.json";
import he from "../../messages/he.json";

import { FIELD_TYPES, fieldTypeLabelKey, parseFieldType } from "./field-type";

describe("field types", () => {
  it("offers Number, Text, Yes/no, Choice and Date, in that order, each labelled in English and Hebrew", () => {
    expect(FIELD_TYPES.map((t) => en.fieldType[t.labelKey])).toEqual(["Number", "Text", "Yes/no", "Choice", "Date"]);
    expect(FIELD_TYPES.map((t) => he.fieldType[t.labelKey])).toEqual(["מספר", "טקסט", "כן/לא", "בחירה", "תאריך"]);
  });

  it("parses a known type and refuses anything else", () => {
    expect(parseFieldType("yes_no")).toBe("yes_no");
    expect(parseFieldType("photo")).toBeNull();
    expect(parseFieldType(null)).toBeNull();
  });

  it("gives the message key for a stored type, an unknown one as Text", () => {
    expect(fieldTypeLabelKey("choice")).toBe("choice");
    expect(fieldTypeLabelKey("yes_no")).toBe("yesNo");
    expect(fieldTypeLabelKey("photo")).toBe("text");
  });
});
