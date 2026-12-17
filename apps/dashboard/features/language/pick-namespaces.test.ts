import { afterEach, describe, expect, it, vi } from "vitest";

import { pickNamespaces } from "./pick-namespaces";

const messages = { taskForm: { save: "Save changes" }, taskStatus: { done: "Done" }, nav: { overview: "Overview" } };

describe("pickNamespaces", () => {
  afterEach(() => vi.unstubAllEnvs());

  it("keeps only the named top-level namespaces", () => {
    expect(pickNamespaces(messages, ["taskForm", "taskStatus"])).toEqual({
      taskForm: { save: "Save changes" },
      taskStatus: { done: "Done" },
    });
  });

  it("refuses a namespace the catalogue doesn't have, outside production", () => {
    expect(() => pickNamespaces(messages, ["taskForm", "tasksForm"])).toThrow(/tasksForm/);
  });

  it("leaves out an unknown namespace in production", () => {
    vi.stubEnv("NODE_ENV", "production");
    expect(pickNamespaces(messages, ["taskForm", "tasksForm"])).toEqual({ taskForm: { save: "Save changes" } });
  });
});
