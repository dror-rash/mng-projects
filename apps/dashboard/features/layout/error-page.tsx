"use client";

import { Button } from "@repo/ui/button";
import { Card } from "@repo/ui/card";
import { useTranslations } from "next-intl";

/**
 * What `app/error.tsx` shows (task 133): generic, in the page's language, never the error itself. Its text is the
 * `errorPage` namespace, which the root layout passes to the browser.
 */
export function ErrorPage({ reset }: { reset: () => void }) {
  const t = useTranslations("errorPage");
  return (
    <main className="mx-auto flex min-h-screen max-w-md items-center p-6">
      <Card className="w-full space-y-4 p-8 text-center">
        <h1 className="text-xl font-semibold">{t("heading")}</h1>
        <p className="text-sm text-muted-foreground">{t("body")}</p>
        <Button onClick={reset}>{t("retry")}</Button>
      </Card>
    </main>
  );
}
