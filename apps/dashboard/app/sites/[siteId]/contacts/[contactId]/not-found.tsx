import { Button } from "@repo/ui/button";
import { Card } from "@repo/ui/card";
import Link from "next/link";
import { getTranslations } from "next-intl/server";

export default async function SiteContactNotFound() {
  const t = await getTranslations("contactForm.notFound");
  return (
    <main className="mx-auto flex min-h-screen max-w-md items-center p-6">
      <Card className="w-full space-y-4 p-8 text-center">
        <h1 className="text-xl font-semibold">{t("heading")}</h1>
        <p className="text-sm text-muted-foreground">{t("body")}</p>
        <Button asChild variant="outline">
          <Link href="/customers">{t("back")}</Link>
        </Button>
      </Card>
    </main>
  );
}
