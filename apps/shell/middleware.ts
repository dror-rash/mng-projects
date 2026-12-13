import { canonicalRedirect } from "@repo/auth/canonical-host";
import { NextResponse, type NextRequest } from "next/server";

// One public address (task 132): Cloud Run serves the shell on two run.app URLs, but sign-in and sign-up only
// accept BETTER_AUTH_URL's origin. A request on the other host goes there. 307, not 308: it keeps a POST's method and
// body and isn't cached for good, so a later change of BETTER_AUTH_URL (status.url, a custom domain) can't loop.
// The Host header, not x-forwarded-host: Cloud Run sets it, and the zones behind the rewrites never see this.
export function middleware(request: NextRequest) {
  const target = canonicalRedirect({
    configured: process.env.BETTER_AUTH_URL,
    host: request.headers.get("host"),
    path: `${request.nextUrl.pathname}${request.nextUrl.search}`,
  });
  return target ? NextResponse.redirect(target, 307) : NextResponse.next();
}

export const config = { matcher: ["/", "/:path*"] };
