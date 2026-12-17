import { createTranslator } from "next-intl";
import { describe, expect, it } from "vitest";

import en from "../../messages/en.json";
import he from "../../messages/he.json";

import { parseProjectInput } from "./project-input";

function form(fields: Record<string, string>) {
  const data = new FormData();
  for (const [key, value] of Object.entries(fields)) data.set(key, value);
  return data;
}

describe("parseProjectInput", () => {
  it("trims the name and description", () => {
    expect(parseProjectInput(form({ name: "  Launch  ", description: " Q4 launch " }))).toEqual({
      ok: true,
      value: { name: "Launch", description: "Q4 launch", organizationId: null, siteId: null },
    });
  });

  it("rejects an empty name with a message key, said in English and Hebrew", () => {
    expect(parseProjectInput(form({ name: "   ", description: "x" }))).toEqual({
      ok: false,
      error: "projectForm.errors.nameRequired",
    });
    expect(createTranslator({ locale: "en", messages: en })("projectForm.errors.nameRequired")).toBe("Project name is required");
    expect(createTranslator({ locale: "he", messages: he })("projectForm.errors.nameRequired")).toBe("יש להזין שם לפרויקט");
  });

  it("stores an empty description as null", () => {
    expect(parseProjectInput(form({ name: "Launch", description: "" }))).toEqual({
      ok: true,
      value: { name: "Launch", description: null, organizationId: null, siteId: null },
    });
  });

  it("reads the chosen customer, or none when left empty", () => {
    const withCustomer = parseProjectInput(form({ name: "Launch", customerId: "cust-1" }));
    const without = parseProjectInput(form({ name: "Launch", customerId: "" }));

    expect(withCustomer.ok && withCustomer.value.organizationId).toBe("cust-1");
    expect(without.ok && without.value.organizationId).toBeNull();
  });

  it("reads the chosen site, or none when left empty", () => {
    const withSite = parseProjectInput(form({ name: "Launch", customerId: "cust-1", siteId: " site-1 " }));
    const without = parseProjectInput(form({ name: "Launch", customerId: "cust-1", siteId: "" }));

    expect(withSite.ok && withSite.value.siteId).toBe("site-1");
    expect(without.ok && without.value.siteId).toBeNull();
  });
});
