import { SignupForm } from "@/features/auth/signup-form";
import { ClientMessages } from "@/features/language/client-messages";
import { PageLanguageSwitch } from "@/features/language/page-language-switch";
import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("signup");
  return { title: t("title") };
}

export default async function SignupPage({ searchParams }: { searchParams: Promise<{ next?: string }> }) {
  const { next } = await searchParams;
  const t = await getTranslations("signup");

  return (
    <>
      <PageLanguageSwitch />
      <main className="mx-auto max-w-sm space-y-6 p-8">
        <h1 className="text-2xl font-semibold">{t("heading")}</h1>
        <ClientMessages namespaces={["signup", "authErrors"]}>
          <SignupForm next={next} />
        </ClientMessages>
        <p className="text-sm text-muted-foreground">
          {t("alreadyRegistered")}{" "}
          <a className="underline" href={`/login${next ? `?next=${encodeURIComponent(next)}` : ""}`}>{t("logIn")}</a>
        </p>
      </main>
    </>
  );
}
