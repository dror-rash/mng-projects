import { createTranslator } from "next-intl";
import { describe, expect, it } from "vitest";

import en from "../../messages/en.json";
import he from "../../messages/he.json";

// How many sites a sub-company has, on its row on its parent's page (task 072): the `subCompanies.siteCount` message.
const english = createTranslator({ locale: "en", messages: en, namespace: "subCompanies" });
const hebrew = createTranslator({ locale: "he", messages: he, namespace: "subCompanies" });

describe("subCompanies.siteCount", () => {
  it("says there are no sites", () => {
    expect(english("siteCount", { count: 0 })).toBe("No sites");
    expect(hebrew("siteCount", { count: 0 })).toBe("אין אתרים");
  });

  it("counts one site", () => {
    expect(english("siteCount", { count: 1 })).toBe("1 site");
    expect(hebrew("siteCount", { count: 1 })).toBe("אתר אחד");
  });

  it("counts several sites", () => {
    expect(english("siteCount", { count: 2 })).toBe("2 sites");
    expect(hebrew("siteCount", { count: 2 })).toBe("2 אתרים");
  });
});
