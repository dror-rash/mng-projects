import { createTranslator } from "next-intl";
import { describe, expect, it } from "vitest";

import en from "../../messages/en.json";
import he from "../../messages/he.json";

import { visitName } from "./visit-name";

const english = createTranslator({ locale: "en", messages: en, namespace: "visits" });
const hebrew = createTranslator({ locale: "he", messages: he, namespace: "visits" });

describe("visitName", () => {
  it("is the notes' first line, shortened", () => {
    expect(visitName("Panel replaced\nBreaker 4 trips", "2026-10-30", "en", english)).toBe("Panel replaced");
    expect(visitName("x".repeat(80), "2026-10-30", "en", english)).toHaveLength(60);
  });

  it("is the visit's date without notes", () => {
    expect(visitName(null, "2026-10-30", "en", english)).toBe("Visit on Oct 30, 2026");
    expect(visitName("   ", "2026-10-30", "en", english)).toBe("Visit on Oct 30, 2026");
  });

  it("is in the page's language, the date too", () => {
    expect(visitName(null, "2026-10-30", "he", hebrew)).toBe("ביקור ב־30.10.2026");
  });
});
