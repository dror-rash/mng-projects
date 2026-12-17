import { describe, expect, it } from "vitest";

import en from "../../messages/en.json";
import he from "../../messages/he.json";

import {
  ORGANIZATION_KINDS,
  ORGANIZATION_STATUSES,
  organizationStatusLabelKey,
  parseOrganizationStatus,
} from "./organization-kinds";

describe("ORGANIZATION_STATUSES", () => {
  it("lists statuses in lifecycle order", () => {
    expect(ORGANIZATION_STATUSES.map((s) => s.status)).toEqual(["lead", "active", "past"]);
  });

  it("labels every status in English and Hebrew", () => {
    expect(ORGANIZATION_STATUSES.map((s) => en.organizationStatus[s.labelKey])).toEqual(["Lead", "Active", "Past"]);
    expect(ORGANIZATION_STATUSES.map((s) => he.organizationStatus[s.labelKey])).toEqual(["ליד", "פעיל", "לשעבר"]);
  });
});

describe("parseOrganizationStatus", () => {
  it("accepts a known status and rejects anything else", () => {
    expect(parseOrganizationStatus("past")).toBe("past");
    expect(parseOrganizationStatus("archived")).toBeNull();
    expect(parseOrganizationStatus(null)).toBeNull();
  });
});

describe("organizationStatusLabelKey", () => {
  it("gives the message key for a status", () => {
    expect(organizationStatusLabelKey("lead")).toBe("lead");
    expect(organizationStatusLabelKey("past")).toBe("past");
  });

  it("reads an unknown stored status as the default, active", () => {
    expect(organizationStatusLabelKey("inactive")).toBe("active");
  });
});

describe("ORGANIZATION_KINDS", () => {
  it("names every kind, one and many, in English and Hebrew", () => {
    expect(ORGANIZATION_KINDS.map((k) => [en.organizationKind[k.labelKey], en.organizationKind[k.pluralKey]])).toEqual([
      ["Customer", "Customers"],
    ]);
    expect(ORGANIZATION_KINDS.map((k) => [he.organizationKind[k.labelKey], he.organizationKind[k.pluralKey]])).toEqual([
      ["לקוח", "לקוחות"],
    ]);
  });
});
