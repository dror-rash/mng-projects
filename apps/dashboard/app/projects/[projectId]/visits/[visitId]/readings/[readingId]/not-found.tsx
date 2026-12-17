import { Button } from "@repo/ui/button";
import { Card } from "@repo/ui/card";
import Link from "next/link";
import { getTranslations } from "next-intl/server";

/** The same page for a made-up reading, another visit's, a deleted visit's, or one the user can't see (task 061). */
export default async function ReadingNotFound() {
  const t = await getTranslations("readings.notFound");
  return (
    <main className="mx-auto flex min-h-screen max-w-md items-center p-6">
      <Card className="w-full space-y-4 p-8 text-center">
        <h1 className="text-xl font-semibold">{t("heading")}</h1>
        <p className="text-sm text-muted-foreground">{t("body")}</p>
        <Button asChild variant="outline">
          <Link href="/">{t("back")}</Link>
        </Button>
      </Card>
    </main>
  );
}
