import { alias, and, asc, customerLabelOf, desc, eq, getDb, getTableColumns, gte, isNull, lt, lte, ne, schema, type SQL, sql, withAccess } from "@repo/db";
import { cache } from "react";

import { canSeeProject } from "@/features/access/predicates";
import { inCompanyGroup } from "@/features/organizations/queries";
import { visibleProjects } from "@/features/projects/queries";
import type { CalendarDate } from "@/features/tasks/due-dates";
import type { OverviewCount, OverviewWindow } from "@/features/tasks/overview";

import { DEFAULT_PRIORITY, TASK_PRIORITIES } from "./task-priority";

const assignee = alias(schema.user, "assignee");

/** SQL condition: tasks (not deleted) of the projects `userId` can see in a workspace. For queries joining `project`. */
function visibleTasks(userId: string, workspaceId: string) {
  return and(visibleProjects(userId, workspaceId), isNull(schema.task.deletedAt));
}
const assigneeMembership = alias(schema.workspaceMember, "assignee_membership");

/**
 * Task columns with the task's customer and assignee names (null when none). The customer's name comes
 * from `customer_name`, so it shows only while the user may see it (rule 7a: a partner sees an unassigned
 * customer as none). An assignee who is no longer a member of the project's workspace counts as none.
 * Inside `withAccess`; callers check the project is visible to the user (`getProjectForUser`) first.
 */
function selectWithNames() {
  return getDb()
    .select({
      ...getTableColumns(schema.task),
      customerName: customerLabelOf(schema.task.organizationId, schema.project.workspaceId),
      assigneeName: assignee.name,
    })
    .from(schema.task)
    .innerJoin(schema.project, eq(schema.task.projectId, schema.project.id))
    .leftJoin(
      assigneeMembership,
      and(eq(assigneeMembership.userId, schema.task.assigneeId), eq(assigneeMembership.workspaceId, schema.project.workspaceId)),
    )
    .leftJoin(assignee, eq(assigneeMembership.userId, assignee.id));
}

/** The project's tasks (not deleted), oldest first, with customer and assignee names (`selectWithNames`). */
export async function listProjectTasks(userId: string, projectId: string) {
  return withAccess(userId, async () =>
    selectWithNames()
      .where(and(eq(schema.task.projectId, projectId), isNull(schema.task.deletedAt)))
      .orderBy(asc(schema.task.createdAt)),
  );
}

/** The task with customer and assignee names, only if it belongs to `projectId` (not deleted). */
export const getProjectTask = cache(async function getProjectTask(userId: string, projectId: string, taskId: string) {
  const [task] = await withAccess(userId, () =>
    selectWithNames().where(
      and(eq(schema.task.id, taskId), eq(schema.task.projectId, projectId), isNull(schema.task.deletedAt)),
    ),
  );
  return task ?? null;
});

/** Open (not Done) tasks about one customer, across the workspace's projects `userId` can see, newest first. */
export async function listCustomerOpenTasks(userId: string, workspaceId: string, organizationId: string) {
  return withAccess(userId, async () =>
    getDb()
      .select({
        id: schema.task.id,
        title: schema.task.title,
        status: schema.task.status,
        projectId: schema.project.id,
        projectName: schema.project.name,
      })
      .from(schema.task)
      .innerJoin(schema.project, eq(schema.task.projectId, schema.project.id))
      .where(
        and(
          visibleTasks(userId, workspaceId),
          inCompanyGroup(schema.task.organizationId, organizationId),
          ne(schema.task.status, "done"),
        ),
      )
      .orderBy(desc(schema.task.createdAt)),
  );
}

/** SQL mirror of `byPriority`: the priority's place in TASK_PRIORITIES, unknown values ranked as the default. */
const priorityRank = sql`case ${schema.task.priority} ${sql.join(
  TASK_PRIORITIES.map((p, i) => sql`when ${p.priority} then ${sql.raw(String(i))}`),
  sql` `,
)} else ${sql.raw(String(TASK_PRIORITIES.findIndex((p) => p.priority === DEFAULT_PRIORITY)))} end`;

/**
 * Open tasks assigned to `userId`, in every workspace they belong to, with project and workspace names.
 * Ordered like `byDueThenPriority`: due date (undated last), priority, created, then id in byte order (as JS).
 */
export async function listMyOpenTasks(userId: string) {
  return withAccess(userId, async () =>
    getDb()
      .select({
        id: schema.task.id,
        title: schema.task.title,
        status: schema.task.status,
        priority: schema.task.priority,
        dueDate: schema.task.dueDate,
        createdAt: schema.task.createdAt,
        projectId: schema.project.id,
        projectName: schema.project.name,
        workspaceName: schema.workspace.name,
      })
      .from(schema.task)
      .innerJoin(schema.project, eq(schema.task.projectId, schema.project.id))
      .innerJoin(schema.workspace, eq(schema.project.workspaceId, schema.workspace.id))
      .where(
        and(
          eq(schema.task.assigneeId, userId),
          ne(schema.task.status, "done"),
          isNull(schema.task.deletedAt),
          isNull(schema.project.deletedAt),
          canSeeProject(userId, schema.project.id),
        ),
      )
      .orderBy(
        sql`${schema.task.dueDate} asc nulls last`,
        priorityRank,
        asc(schema.task.createdAt),
        sql`${schema.task.id} collate "C"`,
      ),
  );
}

const countAll = () => sql<number>`count(*)`.mapWith(Number);
const countWhere = (condition: SQL | undefined) => sql<number>`count(*) filter (where ${condition})`.mapWith(Number);

/** Task counts per project and status for the projects `userId` can see (one row per pair), for progress meters. */
export async function countTasksByProjectAndStatus(userId: string, workspaceId: string) {
  return withAccess(userId, async () =>
    getDb()
        .select({ projectId: schema.task.projectId, status: schema.task.status, count: countAll() })
        .from(schema.task)
        .innerJoin(schema.project, eq(schema.task.projectId, schema.project.id))
        .where(visibleTasks(userId, workspaceId))
        .groupBy(schema.task.projectId, schema.task.status),
  );
}

/** Open tasks due before `today`, per project `userId` can see in the workspace (projects with none are left out). */
export async function countOverdueTasksByProject(userId: string, workspaceId: string, today: CalendarDate) {
  const rows = await withAccess(userId, () =>
    getDb()
      .select({ projectId: schema.task.projectId, count: countAll() })
      .from(schema.task)
      .innerJoin(schema.project, eq(schema.task.projectId, schema.project.id))
      .where(and(visibleTasks(userId, workspaceId), ne(schema.task.status, "done"), lt(schema.task.dueDate, today)))
      .groupBy(schema.task.projectId),
  );
  return new Map(rows.map((r) => [r.projectId, r.count]));
}

/**
 * The home page's task counts per status: due before `today`, due from `today` through `dueSoonUntil`,
 * and created / completed since `since` (inclusive, no upper bound: the database clock may run ahead).
 * Timestamps are bound through their column, so they compare in UTC like the stored values.
 */
export async function countWorkspaceOverview(
  userId: string,
  workspaceId: string,
  window: OverviewWindow,
): Promise<OverviewCount[]> {
  const { task } = schema;
  return withAccess(userId, async () =>
    getDb()
      .select({
        status: task.status,
        count: countAll(),
        overdue: countWhere(lt(task.dueDate, window.today)),
        dueSoon: countWhere(and(gte(task.dueDate, window.today), lte(task.dueDate, window.dueSoonUntil))),
        created: countWhere(gte(task.createdAt, window.since)),
        completed: countWhere(gte(task.completedAt, window.since)),
      })
      .from(task)
      .innerJoin(schema.project, eq(task.projectId, schema.project.id))
      .where(visibleTasks(userId, workspaceId))
      .groupBy(task.status),
  );
}
