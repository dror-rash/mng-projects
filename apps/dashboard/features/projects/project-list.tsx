import { formatDay, type Locale } from "@repo/i18n";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@repo/ui/card";
import { Meter } from "@repo/ui/meter";
import Link from "next/link";
import { useTranslations } from "next-intl";

import type { TaskSummary } from "@/features/tasks/progress";

type Project = {
  id: string;
  name: string;
  description: string | null;
  createdAt: Date;
  organizationId?: string;
  customerName?: string | null;
};

const NO_TASKS: TaskSummary = { total: 0, done: 0, open: 0, completionRate: 0 };

/** Not `async`: `useTranslations` works in a Server Component and under `MessagesProvider` in tests (ARCHITECTURE.md). */
export function ProjectList({
  projects,
  progress,
  showCustomer = true,
  linkCustomers = true,
  locale,
}: {
  projects: Project[];
  progress: Map<string, TaskSummary>;
  /** Off on a customer's own page, where every project is theirs. */
  showCustomer?: boolean;
  /** Off for a partner's users, who see customer names but no customer pages. */
  linkCustomers?: boolean;
  /** The page's language, for the start date (UTC). */
  locale: Locale;
}) {
  const t = useTranslations("projects");
  return (
    <ul className="grid gap-4 md:grid-cols-2">
      {projects.map((project) => {
        const summary = progress.get(project.id) ?? NO_TASKS;
        return (
          <li key={project.id}>
            <Card>
              <CardHeader>
                <CardTitle className="text-lg">
                  <Link href={`/projects/${project.id}`} dir="auto" className="hover:underline">
                    {project.name}
                  </Link>
                </CardTitle>
                {project.description && <CardDescription dir="auto">{project.description}</CardDescription>}
                {showCustomer && project.organizationId && project.customerName && (
                  <p className="text-xs text-muted-foreground">
                    {t.rich("tiles.forCustomer", {
                      name: project.customerName,
                      customer: (chunks) =>
                        linkCustomers ? (
                          <Link href={`/customers/${project.organizationId}`} dir="auto" className="font-medium text-foreground hover:underline">
                            {chunks}
                          </Link>
                        ) : (
                          <span dir="auto" className="font-medium text-foreground">{chunks}</span>
                        ),
                    })}
                  </p>
                )}
              </CardHeader>
              <CardContent className="space-y-2">
                <Meter label={t("progressLabel", { name: project.name })} value={summary.completionRate} />
                <div className="flex items-center justify-between text-xs text-muted-foreground">
                  <span>{t("tiles.started", { date: formatDay(project.createdAt, locale) })}</span>
                  <span className="font-medium text-foreground">
                    {summary.total === 0 ? t("noTasksYet") : t("tiles.tasksDone", { done: summary.done, total: summary.total })}
                  </span>
                </div>
              </CardContent>
            </Card>
          </li>
        );
      })}
    </ul>
  );
}
