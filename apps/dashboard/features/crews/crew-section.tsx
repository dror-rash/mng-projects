import { Button } from "@repo/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@repo/ui/card";
import { useTranslations } from "next-intl";
import type { ReactNode } from "react";

type CrewMember = { userId: string; name: string };

/**
 * A project's crew (task 056): the workers who see it and work on its tasks. Admins get "Remove <name>" on
 * each and the `addForm`; without `removeAction` it is a plain list. The page passes the server action and
 * the form, so this stays free of server code. Its text comes from the `crew` messages.
 */
export function CrewSection({
  projectId,
  crew,
  removeAction,
  addForm,
}: {
  projectId: string;
  crew: CrewMember[];
  removeAction?: (formData: FormData) => void | Promise<void>;
  addForm?: ReactNode;
}) {
  const t = useTranslations("crew");
  return (
    <section aria-labelledby="crew-heading">
      <Card>
        <CardHeader>
          <CardTitle id="crew-heading" className="text-base">{t("heading")}</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4 text-sm">
          {crew.length === 0 ? (
            <p className="text-muted-foreground">{t("empty")}</p>
          ) : (
            <ul className="divide-y">
              {crew.map((member) => (
                <li key={member.userId} className="flex items-center justify-between gap-3 py-2 first:pt-0">
                  <span dir="auto" className="font-medium">{member.name}</span>
                  {removeAction && (
                    <form action={removeAction}>
                      <input type="hidden" name="projectId" value={projectId} />
                      <input type="hidden" name="userId" value={member.userId} />
                      <Button type="submit" variant="ghost" size="sm">
                        {t.rich("remove", { name: member.name, hidden: (chunks) => <span className="sr-only">{chunks}</span> })}
                      </Button>
                    </form>
                  )}
                </li>
              ))}
            </ul>
          )}
          {addForm && <div className="border-t pt-4">{addForm}</div>}
        </CardContent>
      </Card>
    </section>
  );
}
