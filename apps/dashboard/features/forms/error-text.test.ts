import { afterEach, describe, expect, it, vi } from "vitest";

import { translateError } from "./error-text";

const messages: Record<string, string> = {
  "projectForm.errors.nameRequired": "Project name is required",
  "customerForm.errors.deleteSubCompaniesFirst": "Delete its sub-companies first: {names}",
};
const t = Object.assign(
  (key: string, values?: Record<string, string | number>) =>
    messages[key]!.replace(/\{(\w+)\}/g, (_, name: string) => String(values?.[name] ?? "")),
  { has: (key: string) => key in messages },
);

describe("translateError", () => {
  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllEnvs();
  });

  it("translates a key, filling its placeholders", () => {
    expect(translateError(t, "projectForm.errors.nameRequired")).toBe("Project name is required");
    expect(translateError(t, "customerForm.errors.deleteSubCompaniesFirst", { names: "Acme Retail" })).toBe(
      "Delete its sub-companies first: Acme Retail",
    );
  });

  it("shows text that isn't a key as it is, without a complaint", () => {
    const error = vi.spyOn(console, "error").mockImplementation(() => {});
    expect(translateError(t, "Something went wrong.")).toBe("Something went wrong.");
    expect(translateError(t, undefined)).toBeUndefined();
    expect(error).not.toHaveBeenCalled();
  });

  it("logs a key the page's messages don't have, outside production", () => {
    const error = vi.spyOn(console, "error").mockImplementation(() => {});
    expect(translateError(t, "taskForm.errors.titleRequired")).toBe("taskForm.errors.titleRequired");
    expect(error).toHaveBeenCalledWith(expect.stringContaining("taskForm.errors.titleRequired"));
  });

  it("stays quiet about a missing key in production", () => {
    vi.stubEnv("NODE_ENV", "production");
    const error = vi.spyOn(console, "error").mockImplementation(() => {});
    expect(translateError(t, "taskForm.errors.titleRequired")).toBe("taskForm.errors.titleRequired");
    expect(error).not.toHaveBeenCalled();
  });
});
