type CanonicalInput = {
  /** The app's origin, `BETTER_AUTH_URL`. Only an https value turns the redirect on (production). */
  configured?: string | null;
  /** The request's `Host` header, as Cloud Run passes it. */
  host?: string | null;
  /** The request's path and query. */
  path: string;
};

/**
 * Where to send a request that reached the shell on a host other than the app's configured origin, or null
 * (task 132). A Cloud Run service answers on two run.app URLs, and Better Auth trusts only `BETTER_AUTH_URL`:
 * a form posted from the other one fails with "Invalid origin". Redirecting keeps one origin, one set of
 * cookies and no extra trusted origin. Off without an https configured origin, so local runs, CI (http
 * localhost) and previews (no `BETTER_AUTH_URL`) are unchanged. The target is always on the configured origin.
 */
export function canonicalRedirect({ configured, host, path }: CanonicalInput): string | null {
  if (!configured || !host) return null;
  let origin: URL;
  try {
    origin = new URL(configured);
  } catch {
    return null;
  }
  if (origin.protocol !== "https:") return null;
  if (host.trim().toLowerCase() === origin.host) return null;

  // Resolve against the origin, then keep only path + query: a path like "//evil.example" can't change hosts.
  const { pathname, search } = new URL(path, origin.origin);
  const target = new URL(origin.origin);
  target.pathname = pathname;
  target.search = search;
  return target.toString();
}
