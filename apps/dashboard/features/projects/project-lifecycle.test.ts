import { describe, expect, it } from "vitest";

import en from "../../messages/en.json";
import he from "../../messages/he.json";

import { PROJECT_LIFECYCLE, parseProjectLifecycle, projectLifecycleLabelKey } from "./project-lifecycle";

describe("parseProjectLifecycle", () => {
  it("accepts active and canceled", () => {
    expect(parseProjectLifecycle("active")).toBe("active");
    expect(parseProjectLifecycle("canceled")).toBe("canceled");
  });

  it("rejects anything else", () => {
    expect(parseProjectLifecycle("archived")).toBeNull();
    expect(parseProjectLifecycle(undefined)).toBeNull();
    expect(parseProjectLifecycle(null)).toBeNull();
  });
});

describe("projectLifecycleLabelKey", () => {
  it("gives the message key for a lifecycle", () => {
    expect(projectLifecycleLabelKey("canceled")).toBe("canceled");
    expect(projectLifecycleLabelKey("active")).toBe("active");
  });

  it("treats an unknown stored value as active", () => {
    expect(projectLifecycleLabelKey("archived")).toBe("active");
  });
});

describe("PROJECT_LIFECYCLE", () => {
  it("lists active first, the default", () => {
    expect(PROJECT_LIFECYCLE.map((l) => l.status)).toEqual(["active", "canceled"]);
  });

  it("labels each lifecycle in English and Hebrew", () => {
    expect(PROJECT_LIFECYCLE.map((l) => en.projectLifecycle[l.labelKey])).toEqual(["Active", "Canceled"]);
    expect(PROJECT_LIFECYCLE.map((l) => he.projectLifecycle[l.labelKey])).toEqual(["פעיל", "בוטל"]);
  });
});
