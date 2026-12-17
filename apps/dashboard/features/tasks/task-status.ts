/**
 * Board columns in workflow order. Add a status here and the board, parsing, and grouping follow.
 * `labelKey` is a key in the `taskStatus` messages (ADR-0011): the caller translates it.
 * `chartSlot` is the status's color in charts (`--chart-N`): In progress is amber, since orange-red is the accent's (task 118).
 */
export const TASK_STATUSES = [
  { status: "todo", labelKey: "todo", chartSlot: 1 },
  { status: "in_progress", labelKey: "inProgress", chartSlot: 4 },
  { status: "done", labelKey: "done", chartSlot: 3 },
] as const;

export type TaskStatus = (typeof TASK_STATUSES)[number]["status"];

export type TaskStatusLabelKey = (typeof TASK_STATUSES)[number]["labelKey"];

const DEFAULT_STATUS: TaskStatus = "todo";

export function parseTaskStatus(value: unknown): TaskStatus | null {
  return TASK_STATUSES.find((s) => s.status === value)?.status ?? null;
}

/** The message key for a stored status (an unknown value shows as To do). */
export function taskStatusLabelKey(value: unknown): TaskStatusLabelKey {
  const status = parseTaskStatus(value) ?? DEFAULT_STATUS;
  return TASK_STATUSES.find((s) => s.status === status)!.labelKey;
}

export function groupTasksByStatus<T extends { status: string }>(tasks: T[]) {
  return TASK_STATUSES.map(({ status, labelKey, chartSlot }) => ({
    status,
    labelKey,
    chartSlot,
    tasks: tasks.filter((t) => (parseTaskStatus(t.status) ?? DEFAULT_STATUS) === status),
  }));
}
