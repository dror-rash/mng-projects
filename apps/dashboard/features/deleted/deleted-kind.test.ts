import { describe, expect, it } from "vitest";

import en from "../../messages/en.json";
import he from "../../messages/he.json";

import { DELETED_KINDS, deletedKindLabelKey, parseDeletedKind } from "./deleted-kind";

describe("parseDeletedKind", () => {
  it("accepts every kind that can be deleted and restored", () => {
    for (const kind of ["project", "task", "customer", "contact", "note", "partner", "site", "site_contact", "visit", "attachment", "report"]) {
      expect(parseDeletedKind(kind)).toBe(kind);
    }
  });

  it("rejects anything else", () => {
    expect(parseDeletedKind("workspace")).toBeNull();
    expect(parseDeletedKind("invite")).toBeNull();
    expect(parseDeletedKind("Project")).toBeNull();
    expect(parseDeletedKind("")).toBeNull();
    expect(parseDeletedKind(undefined)).toBeNull();
    expect(parseDeletedKind(null)).toBeNull();
  });
});

describe("deletedKindLabelKey", () => {
  it("gives the message key for a kind", () => {
    expect(deletedKindLabelKey("project")).toBe("project");
    expect(deletedKindLabelKey("site_contact")).toBe("siteContact");
  });
});

describe("DELETED_KINDS", () => {
  it("lists the kinds with their labels", () => {
    expect(DELETED_KINDS.map((k) => `${k.kind}:${en.deletedKind[k.labelKey]}`)).toEqual([
      "project:Project",
      "task:Task",
      "customer:Customer",
      "contact:Contact",
      "note:Note",
      "partner:Partner",
      "site:Site",
      "site_contact:Site contact",
      "visit:Visit",
      "attachment:Photo or file",
      "report:Report",
    ]);
  });

  it("names every kind in Hebrew", () => {
    for (const k of DELETED_KINDS) {
      expect(he.deletedKind[k.labelKey]).toMatch(/[\u0590-\u05FF]/);
    }
  });
});
