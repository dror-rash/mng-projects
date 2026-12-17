import { createTranslator } from "next-intl";
import { describe, expect, it } from "vitest";

import en from "../../messages/en.json";
import he from "../../messages/he.json";

import {
  ASSIGNABLE_ROLES,
  keepsAnAdmin,
  normalizeWorkspaceRole,
  parseAssignableRole,
  parseRoleChoice,
  roleChoiceMessage,
  roleChoiceText,
  roleChoiceValue,
  parseWorkspaceRole,
  WORKSPACE_ROLES,
  workspaceRoleLabelKey,
} from "./roles";

describe("WORKSPACE_ROLES", () => {
  it("has Admin, Auditor, Worker and Partner", () => {
    expect(WORKSPACE_ROLES.map((r) => en.role[r.labelKey])).toEqual(["Admin", "Auditor", "Worker", "Partner"]);
  });

  it("names every role in Hebrew", () => {
    expect(WORKSPACE_ROLES.map((r) => he.role[r.labelKey])).toEqual(["מנהל", "מבקר", "עובד שטח", "שותף"]);
  });
});

describe("workspaceRoleLabelKey", () => {
  it("gives the message key for a stored role", () => {
    expect(workspaceRoleLabelKey("worker")).toBe("worker");
    expect(workspaceRoleLabelKey("partner")).toBe("partner");
  });

  it("reads an unknown stored role as the least privileged one, auditor", () => {
    expect(workspaceRoleLabelKey("owner")).toBe("auditor");
  });
});

describe("parseWorkspaceRole", () => {
  it("accepts a known role and rejects anything else", () => {
    expect(parseWorkspaceRole("admin")).toBe("admin");
    expect(parseWorkspaceRole("auditor")).toBe("auditor");
    expect(parseWorkspaceRole("owner")).toBeNull();
  });

  it("rejects the removed member role", () => {
    expect(parseWorkspaceRole("member")).toBeNull();
  });
});

describe("parseAssignableRole", () => {
  it("accepts the roles an admin gives on the members page or an invite link", () => {
    expect(ASSIGNABLE_ROLES.map((r) => en.role[r.labelKey])).toEqual(["Admin", "Auditor", "Worker"]);
    expect(parseAssignableRole("admin")).toBe("admin");
    expect(parseAssignableRole("auditor")).toBe("auditor");
    expect(parseAssignableRole("worker")).toBe("worker");
  });

  it("rejects partner, which needs a partner company, and unknown roles", () => {
    expect(parseAssignableRole("partner")).toBeNull();
    expect(parseAssignableRole("member")).toBeNull();
  });
});

describe("normalizeWorkspaceRole", () => {
  it("keeps a known stored role", () => {
    expect(normalizeWorkspaceRole("admin")).toBe("admin");
  });

  it("treats an unknown stored role as the least privileged, auditor", () => {
    expect(normalizeWorkspaceRole("member")).toBe("auditor");
  });
});

describe("keepsAnAdmin", () => {
  const members = [
    { userId: "a", role: "admin" },
    { userId: "b", role: "auditor" },
  ];

  it("refuses to remove or demote the last admin", () => {
    expect(keepsAnAdmin(members, { userId: "a", role: null })).toBe(false);
    expect(keepsAnAdmin(members, { userId: "a", role: "auditor" })).toBe(false);
  });

  it("allows it when another admin remains", () => {
    const twoAdmins = [...members, { userId: "c", role: "admin" }];
    expect(keepsAnAdmin(twoAdmins, { userId: "a", role: null })).toBe(true);
  });

  it("allows changes to people who aren't admins", () => {
    expect(keepsAnAdmin(members, { userId: "b", role: null })).toBe(true);
    expect(keepsAnAdmin(members, { userId: "b", role: "admin" })).toBe(true);
  });
});

describe("role choices (invite links and the members page)", () => {
  it("reads admin and auditor without a partner", () => {
    expect(parseRoleChoice("admin")).toEqual({ role: "admin", partnerId: null });
    expect(parseRoleChoice("auditor")).toEqual({ role: "auditor", partnerId: null });
  });

  it("reads a partner choice with its partner company", () => {
    expect(parseRoleChoice("partner:p-1")).toEqual({ role: "partner", partnerId: "p-1" });
  });

  it("rejects a partner without a company, unknown roles and missing values", () => {
    expect(parseRoleChoice("partner")).toBeNull();
    expect(parseRoleChoice("partner:")).toBeNull();
    expect(parseRoleChoice("member")).toBeNull();
    expect(parseRoleChoice(null)).toBeNull();
  });

  it("writes the value a select option carries", () => {
    expect(roleChoiceValue("admin", null)).toBe("admin");
    expect(roleChoiceValue("partner", "p-1")).toBe("partner:p-1");
    expect(parseRoleChoice(roleChoiceValue("partner", "p-1"))).toEqual({ role: "partner", partnerId: "p-1" });
  });

  it("labels a partner choice with the partner's name", () => {
    expect(roleChoiceMessage("auditor", null)).toEqual({ key: "auditor" });
    expect(roleChoiceMessage("partner", "Northwind")).toEqual({ key: "partnerOf", values: { name: "Northwind" } });
    expect(roleChoiceMessage("partner", null)).toEqual({ key: "partner" });
    expect(en.role.partnerOf).toBe("Partner: {name}");
    expect(he.role.partnerOf).toBe("שותף: {name}");
  });

  it("puts a role choice in the page's language", () => {
    const t = createTranslator({ locale: "he", messages: he, namespace: "role" });
    const hebrew = (key: string, values?: { name: string }) => (t as (k: string, v?: { name: string }) => string)(key, values);
    expect(roleChoiceText(hebrew, roleChoiceMessage("partner", "Northwind"))).toBe("שותף: Northwind");
    expect(roleChoiceText(hebrew, roleChoiceMessage("worker", null))).toBe("עובד שטח");
  });
});
