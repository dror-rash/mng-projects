/**
 * Priorities from most to least urgent. Add one here and parsing, labels, and board order follow. `labelKey` is a
 * key in the `taskPriority` messages (ADR-0011), whose `line` says it in a sentence ("High priority").
 */
export const TASK_PRIORITIES = [
  { priority: "high", labelKey: "high" },
  { priority: "medium", labelKey: "medium" },
  { priority: "low", labelKey: "low" },
] as const;

export type TaskPriority = (typeof TASK_PRIORITIES)[number]["priority"];

export type TaskPriorityLabelKey = (typeof TASK_PRIORITIES)[number]["labelKey"];

/** The column default; unknown stored values are treated as this too. */
export const DEFAULT_PRIORITY: TaskPriority = "medium";

export function parseTaskPriority(value: unknown): TaskPriority | null {
  return TASK_PRIORITIES.find((p) => p.priority === value)?.priority ?? null;
}

/** A stored priority, with anything unknown treated as the default. */
export function normalizeTaskPriority(value: unknown): TaskPriority {
  return parseTaskPriority(value) ?? DEFAULT_PRIORITY;
}

function rank(value: string): number {
  return TASK_PRIORITIES.findIndex((p) => p.priority === normalizeTaskPriority(value));
}

/** The message key for a stored priority (an unknown value shows as Medium). */
export function priorityLabelKey(value: string): TaskPriorityLabelKey {
  const priority = normalizeTaskPriority(value);
  return TASK_PRIORITIES.find((p) => p.priority === priority)!.labelKey;
}

/** Comparator: most urgent first. Array sort is stable, so equal priorities keep their order. */
export function byPriority(a: { priority: string }, b: { priority: string }): number {
  return rank(a.priority) - rank(b.priority);
}
