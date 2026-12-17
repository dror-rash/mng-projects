import { describe, expect, it } from "vitest";

import en from "../../messages/en.json";
import he from "../../messages/he.json";

import { FORM_STATUSES, formStatusLabelKey, formStatusOf } from "./form-status";

describe("form statuses", () => {
  it("are Draft, Published and Archived, in that order, each labelled in English and Hebrew", () => {
    expect(FORM_STATUSES.map((s) => en.formStatus[s.labelKey])).toEqual(["Draft", "Published", "Archived"]);
    expect(FORM_STATUSES.map((s) => he.formStatus[s.labelKey])).toEqual(["טיוטה", "פורסם", "בארכיון"]);
  });

  it("reads a stored status, and an unknown one as Archived, which nobody can change", () => {
    expect(formStatusOf("published")).toBe("published");
    expect(formStatusOf("retired")).toBe("archived");
  });

  it("gives the message key for a stored status, an unknown one as Archived", () => {
    expect(formStatusLabelKey("draft")).toBe("draft");
    expect(formStatusLabelKey("retired")).toBe("archived");
  });
});
