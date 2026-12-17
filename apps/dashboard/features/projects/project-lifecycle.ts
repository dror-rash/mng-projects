/**
 * A project's lifecycle, set by hand (ADR-0006 rule 4b): active, or canceled by anyone who can change the
 * project, and reopened the same way. Stored in `project.status` (the Drizzle property `lifecycle`), apart
 * from the status derived from its tasks (`project-status.ts`), which "Canceled" replaces. `labelKey` is a key in
 * the `projectLifecycle` messages (ADR-0011): the caller translates it.
 */
export const PROJECT_LIFECYCLE = [
  { status: "active", labelKey: "active" },
  { status: "canceled", labelKey: "canceled" },
] as const;

export type ProjectLifecycle = (typeof PROJECT_LIFECYCLE)[number]["status"];

export type ProjectLifecycleLabelKey = (typeof PROJECT_LIFECYCLE)[number]["labelKey"];

const DEFAULT_LIFECYCLE: ProjectLifecycle = "active";

export function parseProjectLifecycle(value: unknown): ProjectLifecycle | null {
  return PROJECT_LIFECYCLE.find((l) => l.status === value)?.status ?? null;
}

/** The message key for a stored lifecycle; an unknown value counts as active. */
export function projectLifecycleLabelKey(value: string): ProjectLifecycleLabelKey {
  const lifecycle = parseProjectLifecycle(value) ?? DEFAULT_LIFECYCLE;
  return PROJECT_LIFECYCLE.find((l) => l.status === lifecycle)!.labelKey;
}

/** Whether a stored lifecycle is canceled (an unknown value counts as active). */
export function isCanceled(value: string): boolean {
  return parseProjectLifecycle(value) === "canceled";
}
