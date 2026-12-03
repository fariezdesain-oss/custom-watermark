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
function isSafeLocalPathname(candidate: string): boolean {
  if (
    !candidate.startsWith("/") ||
    candidate.startsWith("//") ||
    candidate.startsWith("/\\") ||
    candidate.includes("\\") ||
    /[\u0000-\u001f\u007f]/.test(candidate)
  ) {
    return false;
  }
  try {
    const decoded = decodeURIComponent(candidate);
    if (
      decoded.startsWith("//") ||
      decoded.startsWith("/\\") ||
      decoded.includes("\\") ||
      /[\u0000-\u001f\u007f]/.test(decoded)
    ) {
      return false;
    }
  } catch {
    return false;
  }
  return true;
}

export function sanitizeNextPath(pathname: string, search = ""): string {
  let rawPath = pathname;
  let rawSearch = search;

  if (!rawSearch && rawPath.includes("?")) {
    const qIdx = rawPath.indexOf("?");
    rawSearch = rawPath.slice(qIdx);
    rawPath = rawPath.slice(0, qIdx);
  }

  if (!isSafeLocalPathname(rawPath)) {
    return "/editor";
  }

  let parsed: URL;
  try {
    parsed = new URL(`${rawPath}${rawSearch}`, "http://localhost");
  } catch {
    return "/editor";
  }

  if (parsed.origin !== "http://localhost" || !isSafeLocalPathname(parsed.pathname)) {
    return "/editor";
  }

  parsed.searchParams.delete("guest");
  const serialized = parsed.searchParams.toString();
  return serialized ? `${parsed.pathname}?${serialized}` : parsed.pathname;
}

/**
 * Rebuilds an editor path preserving optional `preset` and `config` query parameters.
 */
export function buildEditorPathWithQuery(
  basePath: string,
  params: { preset?: string; config?: string },
): string {
  const query = new URLSearchParams();
  if (typeof params.preset === "string" && params.preset) {
    query.set("preset", params.preset);
  }
  if (typeof params.config === "string" && params.config) {
    query.set("config", params.config);
  }
  const serialized = query.toString();
  return serialized ? `${basePath}?${serialized}` : basePath;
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
