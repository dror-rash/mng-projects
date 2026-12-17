"use client";

import { Button } from "@repo/ui/button";

import { authClient } from "./client";

/** Signs out and goes home. `label` is the zone's translated "Log out" (task 097): this package has no catalogue. */
export function SignOutButton({ label }: { label: string }) {
  return (
    <Button
      variant="outline"
      onClick={async () => {
        await authClient.signOut();
        window.location.assign("/"); // hard navigation: works from any zone
      }}
    >
      {label}
    </Button>
  );
}
