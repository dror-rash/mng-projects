import { describe, expect, it } from "vitest";

import en from "../../messages/en.json";
import he from "../../messages/he.json";

import { parseProjectStatus, PROJECT_STATUSES, projectStatus, projectStatusLabelKey } from "./project-status";

describe("projectStatus", () => {
  it("is no tasks when the project has none", () => {
    expect(projectStatus([])).toBe("no_tasks");
  });

  it("is not started when every task is still to do", () => {
    expect(projectStatus([{ status: "todo", count: 3 }])).toBe("not_started");
  });

  it("is in progress once a task is started", () => {
    expect(projectStatus([{ status: "todo", count: 2 }, { status: "in_progress", count: 1 }])).toBe("in_progress");
  });

  it("is in progress when some tasks are done and others aren't started", () => {
    expect(projectStatus([{ status: "todo", count: 2 }, { status: "done", count: 1 }])).toBe("in_progress");
  });

  it("is done when every task is done", () => {
    expect(projectStatus([{ status: "done", count: 4 }])).toBe("done");
  });

  it("counts an unknown task status as not started", () => {
    expect(projectStatus([{ status: "archived", count: 1 }])).toBe("not_started");
  });

  it("ignores statuses with no tasks", () => {
    expect(projectStatus([{ status: "done", count: 2 }, { status: "todo", count: 0 }])).toBe("done");
  });

  it("is canceled for a canceled project, whatever its tasks", () => {
    expect(projectStatus([{ status: "done", count: 2 }], "canceled")).toBe("canceled");
    expect(projectStatus([], "canceled")).toBe("canceled");
  });

  it("is derived from the tasks for an active project, or an unknown stored lifecycle", () => {
    expect(projectStatus([{ status: "done", count: 2 }], "active")).toBe("done");
    expect(projectStatus([{ status: "done", count: 2 }], "archived")).toBe("done");
  });
});

describe("parseProjectStatus", () => {
  it("accepts a known status and rejects anything else", () => {
    expect(parseProjectStatus("in_progress")).toBe("in_progress");
    expect(parseProjectStatus("canceled")).toBe("canceled");
    expect(parseProjectStatus("archived")).toBeNull();
    expect(parseProjectStatus(undefined)).toBeNull();
  });
});

describe("projectStatusLabelKey", () => {
  it("gives the message key for a status", () => {
    expect(projectStatusLabelKey("not_started")).toBe("notStarted");
    expect(projectStatusLabelKey("canceled")).toBe("canceled");
  });
});

describe("PROJECT_STATUSES", () => {
  it("labels every status in English and Hebrew", () => {
    expect(PROJECT_STATUSES.map((s) => en.projectStatus[s.labelKey])).toEqual(["No tasks", "Not started", "In progress", "Done", "Canceled"]);
    expect(PROJECT_STATUSES.map((s) => he.projectStatus[s.labelKey])).toEqual(["אין משימות", "טרם התחיל", "בתהליך", "הושלם", "בוטל"]);
  });
});
