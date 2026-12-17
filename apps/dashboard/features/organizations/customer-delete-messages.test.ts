import { createTranslator } from "next-intl";
import { describe, expect, it } from "vitest";

import en from "../../messages/en.json";
import he from "../../messages/he.json";

// Why a customer or sub-company can't be deleted (task 071): the `customerDelete.inUse` message.
describe("customerDelete.inUse", () => {
  const english = createTranslator({ locale: "en", messages: en, namespace: "customerDelete" });

  it("names the projects for the customer or at its sites", () => {
    expect(english.markup("inUse", { projects: "Forklift bay", bdi: (chunks) => chunks })).toBe(
      "Projects for this customer or at its sites: Forklift bay. Move or delete them first.",
    );
  });

  it("lists several projects in the order given", () => {
    expect(english.markup("inUse", { projects: "Dock lights, Forklift bay", bdi: (chunks) => chunks })).toBe(
      "Projects for this customer or at its sites: Dock lights, Forklift bay. Move or delete them first.",
    );
  });

  it("reads in Hebrew with the names as given", () => {
    const hebrew = createTranslator({ locale: "he", messages: he, namespace: "customerDelete" });
    // The names keep their own direction in a right-to-left sentence.
    expect(hebrew.markup("inUse", { projects: "Forklift bay", bdi: (chunks) => `<bdi>${chunks}</bdi>` })).toContain("<bdi>Forklift bay</bdi>");
  });
});
