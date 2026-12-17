import { describe, expect, it } from "vitest";

import { createTranslator } from "next-intl";

import en from "../../messages/en.json";
import he from "../../messages/he.json";

import { byPriority, normalizeTaskPriority, parseTaskPriority, priorityLabelKey, TASK_PRIORITIES } from "./task-priority";

describe("TASK_PRIORITIES", () => {
  it("lists priorities from most to least urgent, each labelled in English and Hebrew", () => {
    expect(TASK_PRIORITIES.map((p) => en.taskPriority[p.labelKey])).toEqual(["High", "Medium", "Low"]);
    expect(TASK_PRIORITIES.map((p) => he.taskPriority[p.labelKey])).toEqual(["גבוהה", "בינונית", "נמוכה"]);
  });

  it("says a task's priority in a sentence in both languages", () => {
    const line = (locale: "en" | "he", messages: typeof en) =>
      createTranslator({ locale, messages, namespace: "taskPriority" })("line", { priority: messages.taskPriority.high });
    expect(line("en", en)).toBe("High priority");
    expect(line("he", he)).toBe("עדיפות גבוהה");
  });
});

describe("parseTaskPriority", () => {
  it("accepts a known priority and rejects anything else", () => {
    expect(parseTaskPriority("high")).toBe("high");
    expect(parseTaskPriority("urgent")).toBeNull();
    expect(parseTaskPriority(null)).toBeNull();
    expect(parseTaskPriority("High")).toBeNull();
    expect(parseTaskPriority(1)).toBeNull();
  });
});

describe("priorityLabelKey", () => {
  it("gives the message key for a stored priority, treating an unknown one as Medium", () => {
    expect(priorityLabelKey("low")).toBe("low");
    expect(priorityLabelKey("legacy")).toBe("medium");
  });
});

describe("byPriority", () => {
  it("sorts high before medium before low and keeps the original order within a priority", () => {
    const tasks = [
      { id: "1", priority: "low" },
      { id: "2", priority: "medium" },
      { id: "3", priority: "high" },
      { id: "4", priority: "medium" },
      { id: "5", priority: "legacy" },
    ];

    expect([...tasks].sort(byPriority).map((t) => t.id)).toEqual(["3", "2", "4", "5", "1"]);
  });
});

describe("normalizeTaskPriority", () => {
  it("keeps a known priority and treats anything else as Medium", () => {
    expect(normalizeTaskPriority("low")).toBe("low");
    expect(normalizeTaskPriority("legacy")).toBe("medium");
  });
});
