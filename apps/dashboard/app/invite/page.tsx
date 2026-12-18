import { Button } from "@repo/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@repo/ui/card";
import type { Metadata } from "next";
import { cookies } from "next/headers";
import Link from "next/link";
import { getTranslations } from "next-intl/server";

import { requireSession } from "@/features/auth/require-session";
import { ClientMessages } from "@/features/language/client-messages";
import { pageTitle } from "@/features/layout/page-title";
import { inviteState, readInviteToken } from "@/features/workspaces/invite-token";
import { JoinForm } from "@/features/workspaces/join-form";
import { findInvite } from "@/features/workspaces/members";
import { listMemberships } from "@/features/workspaces/queries";

export const dynamic = "force-dynamic";

export async function generateMetadata(): Promise<Metadata> {
  return pageTitle("invite");
}

/** An invite link (/invite/<token>) stashes its token in a cookie and comes here, so no URL carries it. */
export default async function InvitePage() {
  // Signed-out visitors log in (or sign up) first and come back here; the cookie waits for them.
  const session = await requireSession("/invite");
  const token = readInviteToken(await cookies());
  const invite = token ? await findInvite(token) : null;
  const state = invite ? inviteState(invite, new Date()) : null;
  const valid = invite !== null && state === "valid";
  // A link never changes the role of someone already in the workspace (design rule 8d).
  const alreadyMember = valid && (await listMemberships(session.user.id)).some((m) => m.workspaceId === invite.workspaceId);
  const t = await getTranslations("invite");
  const bdi = (chunks: React.ReactNode) => <bdi>{chunks}</bdi>;

  return (
    <main className="mx-auto flex min-h-screen max-w-md items-center p-6">
      <Card className="w-full">
        {alreadyMember ? (
          <>
            <CardHeader>
              <CardTitle>{t("alreadyMember")}</CardTitle>
              <CardDescription>{t.rich("alreadyMemberExplain", { name: invite.workspaceName, bdi })}</CardDescription>
            </CardHeader>
            <CardContent>
              <Button asChild variant="outline">
                <Link href="/">{t("dashboard")}</Link>
              </Button>
            </CardContent>
          </>
        ) : valid ? (
          <>
            <CardHeader>
              <CardTitle>{t.rich("join", { name: invite.workspaceName, bdi })}</CardTitle>
              <CardDescription>{t("joinExplain")}</CardDescription>
            </CardHeader>
            <CardContent>
              <ClientMessages namespaces={["invite"]}>
                <JoinForm />
              </ClientMessages>
            </CardContent>
          </>
        ) : (
          <>
            <CardHeader>
              <CardTitle>
                {/* A deleted partner company's link (design rule 8c). */}
                {state === "partner-deleted" ? t("noLongerValid") : t("invalid")}
              </CardTitle>
              <CardDescription>{t("askAdmin")}</CardDescription>
            </CardHeader>
            <CardContent>
              <Button asChild variant="outline">
                <Link href="/">{t("dashboard")}</Link>
              </Button>
            </CardContent>
          </>
        )}
      </Card>
    </main>
  );
}
