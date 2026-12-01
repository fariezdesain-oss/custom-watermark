import { redirect } from "next/navigation";
import { getSessionCookie } from "better-auth/cookies";
import { getAuthenticatedSession, type AuthenticatedSession } from "./session";

export const PROTECTED_ROUTE_PREFIXES = [
  "/editor",
  "/presets",
  "/history",
  "/settings",
] as const;

/**
 * Checks whether a pathname belongs to an authenticated workspace route.
 */
export function isProtectedPath(pathname: string): boolean {
  return PROTECTED_ROUTE_PREFIXES.some(
    (prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`),
  );
}

/**
 * Normalizes a post-login redirect path, preventing open redirects and stripping
 * any legacy guest-mode query parameters.
 */
export function sanitizeNextPath(pathname: string, search = ""): string {
  const safePath =
    pathname.startsWith("/") && !pathname.startsWith("//") ? pathname : "/editor";
  if (!search) {
    return safePath;
  }

  const params = new URLSearchParams(search.startsWith("?") ? search.slice(1) : search);
  params.delete("guest");
  const serialized = params.toString();
  return serialized ? `${safePath}?${serialized}` : safePath;
}

/**
 * Synchronous edge/proxy guard checking Better Auth session cookie for protected paths.
 * Never allows guest bypass (?guest=1) under any condition.
 */
export function evaluateProxyAuth(request: Request): {
  allowed: boolean;
  redirectTo: URL | null;
} {
  const url = new URL(request.url);
  if (!isProtectedPath(url.pathname)) {
    return { allowed: true, redirectTo: null };
  }

  const sessionCookie = getSessionCookie(request);
  if (sessionCookie) {
    return { allowed: true, redirectTo: null };
  }

  const nextTarget = sanitizeNextPath(url.pathname, url.search);
  const loginUrl = new URL("/login", url.origin);
  loginUrl.searchParams.set("next", nextTarget);
  return { allowed: false, redirectTo: loginUrl };
}

/**
 * Full server-side verification for protected Server Components and layouts.
 * Redirects to /login?next=... whenever auth.api.getSession() fails or returns null.
 */
export async function requirePageSession(
  currentPath: string,
): Promise<AuthenticatedSession> {
  const session = await getAuthenticatedSession();
  if (!session) {
    const safeNext = sanitizeNextPath(currentPath);
    redirect(`/login?next=${encodeURIComponent(safeNext)}`);
  }
  return session;
}
