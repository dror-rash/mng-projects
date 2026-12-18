import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("notFound");
  return { title: { absolute: `${t("title")}: ${t("message")}` } };
}

/**
 * The dashboard's 404 (task 133), for an unknown `/dashboard/…` address and every `notFound()` without a nearer
 * page: worded like Next's built-in page, which is English only, and like the shell's.
 */
export default async function NotFound() {
  const t = await getTranslations("notFound");
  return (
    <main className="flex min-h-screen flex-col items-center justify-center gap-4 p-8 text-center sm:flex-row">
      <h1 className="text-2xl font-medium sm:border-e sm:pe-6">{t("title")}</h1>
      <h2 className="text-sm">{t("message")}</h2>
    </main>
  );
}
