import { LoginForm } from "@/features/auth/login-form";
import { ClientMessages } from "@/features/language/client-messages";
import { PageLanguageSwitch } from "@/features/language/page-language-switch";
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@repo/ui/card";
import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("login");
  return { title: t("title") };
}

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ next?: string }> }) {
  const { next } = await searchParams;
  const t = await getTranslations("login");

  return (
    <>
      <PageLanguageSwitch />
      <main className="flex min-h-[calc(100vh-8rem)] items-center justify-center p-4">
        <Card className="w-full max-w-md shadow-md">
          <CardHeader className="space-y-1 text-center">
            <CardTitle className="text-2xl font-bold tracking-tight">{t("heading")}</CardTitle>
            <CardDescription>{t("description")}</CardDescription>
          </CardHeader>
          <CardContent>
            <ClientMessages namespaces={["login", "authErrors"]}>
              <LoginForm next={next} />
            </ClientMessages>
          </CardContent>
          <CardFooter className="flex justify-center border-t p-4 text-sm text-muted-foreground">
            {t("newHere")}{" "}
            <a
              className="ms-1 font-medium text-foreground underline hover:text-foreground/80"
              href={`/signup${next ? `?next=${encodeURIComponent(next)}` : ""}`}
            >
              {t("createAccount")}
            </a>
          </CardFooter>
        </Card>
      </main>
    </>
  );
}
