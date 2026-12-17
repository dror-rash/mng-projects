import { createTranslator } from "next-intl";
import { describe, expect, it } from "vitest";

import en from "../../messages/en.json";
import he from "../../messages/he.json";

import { ADMINS_ONLY, membershipError } from "./membership-errors";

const english = createTranslator({ locale: "en", messages: en });
const hebrew = createTranslator({ locale: "he", messages: he });

describe("membershipError", () => {
  it("has no error when the change was made", () => {
    expect(membershipError("done")).toBeUndefined();
  });

  it("explains that a workspace keeps an admin", () => {
    expect(membershipError("last-admin")).toBe("members.errors.lastAdmin");
    expect(english("members.errors.lastAdmin")).toBe("A workspace needs at least one admin");
  });

  it("explains that the person is no longer a member", () => {
    expect(membershipError("not-a-member")).toBe("members.errors.notAMember");
    expect(english("members.errors.notAMember")).toBe("Not a member of this workspace");
  });

  it("explains that only admins manage the workspace", () => {
    expect(membershipError("not-an-admin")).toBe(ADMINS_ONLY);
    expect(english(ADMINS_ONLY)).toBe("Only admins can manage this workspace");
  });

  it("explains that the partner isn't one of the workspace's", () => {
    expect(membershipError("unknown-partner")).toBe("members.errors.unknownPartner");
    expect(english("members.errors.unknownPartner")).toBe("Choose a partner of this workspace");
  });

  it("has every message in Hebrew too", () => {
    for (const result of ["last-admin", "not-a-member", "not-an-admin", "unknown-partner"] as const) {
      expect(hebrew.has(membershipError(result) as never)).toBe(true);
    }
  });
});
