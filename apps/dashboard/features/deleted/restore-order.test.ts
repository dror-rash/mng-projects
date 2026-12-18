import { describe, expect, it } from "vitest";

import en from "../../messages/en.json";
import he from "../../messages/he.json";
import { projectRestoreBlock } from "./restore-order";

const live = { customerDeleted: false, siteDeleted: false, siteCompanyDeleted: false };

describe("projectRestoreBlock", () => {
  it("lets a project come back when its customer and site are there", () => {
    expect(projectRestoreBlock(live)).toBeNull();
  });

  it("asks for the customer first when it is deleted", () => {
    expect(projectRestoreBlock({ ...live, customerDeleted: true })).toBe("deleted.errors.restoreCustomerFirst");
  });

  it("asks for the site first when it is deleted", () => {
    expect(projectRestoreBlock({ ...live, siteDeleted: true })).toBe("deleted.errors.restoreSiteFirst");
  });

  it("asks for the customer before the site when both are deleted", () => {
    expect(projectRestoreBlock({ customerDeleted: true, siteDeleted: true, siteCompanyDeleted: true })).toBe("deleted.errors.restoreCustomerFirst");
  });

  it("asks for the site's sub-company first when only that is deleted", () => {
    expect(projectRestoreBlock({ ...live, siteCompanyDeleted: true })).toBe("deleted.errors.restoreSiteCustomerFirst");
  });

  // Catalogue keys, translated by the restore form (task 133), so they must be in both catalogues.
  it("answers with keys both catalogues have", () => {
    const blocks = [{ ...live, customerDeleted: true }, { ...live, siteDeleted: true }, { ...live, siteCompanyDeleted: true }];
    for (const parents of blocks) {
      const [namespace, group, key] = projectRestoreBlock(parents)!.split(".") as ["deleted", "errors", string];
      expect(namespace).toBe("deleted");
      expect(en[namespace][group]).toHaveProperty(key);
      expect(he[namespace][group]).toHaveProperty(key);
    }
  });
});
