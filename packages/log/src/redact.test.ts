import { describe, expect, it } from "vitest";

import { redact, redactString } from "./redact";

// Two gaps in the given redactor (docs/ops/DECISIONS.md, open findings): URL-encoded emails got through, and a UUID
// whose last group happened to be all digits lost that group to the long-digit-run rule.

describe("URL-encoded emails", () => {
  it("redacts an email whose @ is %40", () => {
    expect(redactString("GET /search?q=dana%40example.com&page=2")).toBe("GET /search?q=[REDACTED_EMAIL]&page=2");
  });

  it("redacts a double-encoded @ (%2540) and an encoded + in the local part", () => {
    expect(redactString("next=dana%2540example.com")).toBe("next=[REDACTED_EMAIL]");
    expect(redactString("to=dana.cohen%2Bwork%40example.co.il")).toBe("to=[REDACTED_EMAIL]");
  });

  it("still redacts a plain email", () => {
    expect(redactString("from dana@example.com")).toBe("from [REDACTED_EMAIL]");
  });
});

describe("UUIDs", () => {
  const id = "6f1c2a3b-1d2e-4f5a-8b9c-123456789012";

  it("keeps a UUID whose last group is all digits", () => {
    expect(redactString(`project ${id} saved`)).toBe(`project ${id} saved`);
    expect(redactString(id.toUpperCase())).toBe(id.toUpperCase());
    expect(redact({ project_id: id, workspace_id: "00000000-0000-4000-8000-000000000000" })).toEqual({
      project_id: id,
      workspace_id: "00000000-0000-4000-8000-000000000000",
    });
  });

  it("still redacts long digit runs, phones and emails next to a UUID", () => {
    expect(redactString(`${id} account 123456789 phone 050-123-4567 dana@example.com`)).toBe(
      `${id} account [REDACTED_NUM] phone [REDACTED_PHONE] [REDACTED_EMAIL]`,
    );
  });

  it("doesn't treat a digit run glued to UUID-like text as a UUID", () => {
    expect(redactString("123456789012-1d2e")).toBe("[REDACTED_NUM]-1d2e");
  });
});
