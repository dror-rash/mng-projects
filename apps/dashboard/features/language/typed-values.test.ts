import { createTranslator } from "next-intl";
import { describe, expect, it } from "vitest";

import he from "../../messages/he.json";

// A value people typed (a field's label, a file's name) inside a plain-text Hebrew sentence is isolated with
// FSI…PDI (U+2068…U+2069), so an English or mixed value doesn't reorder the sentence around it (task 100).
// Rich-text messages use <bdi> instead.
const FSI = "⁨";
const PDI = "⁩";

const typed = {
  readingForm: { errors: ["notANumber", "chooseYesNo", "chooseFromList", "notADate", "tooLong", "required"], placeholder: "label" },
  attachments: { messages: ["adding", "failed", "refused"], placeholder: "name" },
} as const;

describe("typed values in Hebrew plain-text messages", () => {
  it("isolate the reading field's label in every reading error", () => {
    for (const key of typed.readingForm.errors) {
      expect(he.readingForm.errors[key]).toContain(`${FSI}{label}${PDI}`);
    }
  });

  it("isolate the file's name in the uploader's messages", () => {
    for (const key of typed.attachments.messages) {
      expect(he.attachments[key]).toContain(`${FSI}{name}${PDI}`);
    }
    expect(he.attachments.added).toContain(`${FSI}{names}${PDI}`);
  });

  it("isolate the record's name in every record page's tab title (task 133)", () => {
    const named = Object.entries(he.meta.titles).filter(([, title]) => title.includes("{name}"));
    expect(named.map(([key]) => key)).toEqual(expect.arrayContaining(["project", "task", "customer", "site", "partner", "readingForm"]));
    for (const [, title] of named) expect(title).toContain(`${FSI}{name}${PDI}`);
  });

  it("keep the value isolated once the message is filled in", () => {
    const t = createTranslator({ locale: "he", messages: he });
    expect(t("readingForm.errors.required", { label: "Voltage (V)" })).toBe(`השדה ${FSI}Voltage (V)${PDI} הוא שדה חובה`);
    expect(t("attachments.failed", { name: "site.jpg" })).toContain(`${FSI}site.jpg${PDI}`);
  });
});
