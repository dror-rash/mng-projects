import { createTranslator } from "next-intl";
import { describe, expect, it } from "vitest";

import en from "../../messages/en.json";
import he from "../../messages/he.json";

import { workspaceDetails } from "./workspace-label";

const english = createTranslator({ locale: "en", messages: en });

describe("workspaceDetails", () => {
  it("gives the role's key and how many members there are", () => {
    expect(workspaceDetails({ role: "admin", memberCount: 3 })).toEqual({ roleKey: "admin", count: 3 });
  });

  it("reads an unknown stored role as the least privileged one", () => {
    expect(workspaceDetails({ role: "owner", memberCount: 2 })).toEqual({ roleKey: "auditor", count: 2 });
  });
});

describe("the switcher's details message", () => {
  it("shows the role and how many members there are", () => {
    expect(english("workspaces.details", { role: english("role.admin"), count: 3 })).toBe("Admin · 3 members");
  });

  it("uses the singular for one member", () => {
    expect(english("workspaces.details", { role: english("role.auditor"), count: 1 })).toBe("Auditor · 1 member");
  });

  it("reads in Hebrew", () => {
    const hebrew = createTranslator({ locale: "he", messages: he });
    expect(hebrew("workspaces.details", { role: hebrew("role.admin"), count: 1 })).toBe("מנהל · חבר אחד");
    expect(hebrew("workspaces.details", { role: hebrew("role.admin"), count: 3 })).toBe("מנהל · 3 חברים");
  });
});
