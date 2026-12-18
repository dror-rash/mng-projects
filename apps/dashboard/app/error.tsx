"use client";

import { ErrorPage } from "@/features/layout/error-page";

/** Fallback for unexpected errors. Invalid form input never lands here; forms show it inline. */
export default function DashboardError({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return <ErrorPage reset={reset} />;
}
