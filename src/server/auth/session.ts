import { headers } from "next/headers";
import { getSessionCookie } from "better-auth/cookies";
import { ApiHttpError } from "@/server/http/api-response";
import { getAuth, type AppAuth } from "./auth";

export interface AuthenticatedUser {
  id: string;
  email: string;
  displayName: string | null;
  image: string | null;
}

export interface AuthenticatedSession {
  sessionId: string;
  user: AuthenticatedUser;
}

/**
 * Reads and verifies the active Better Auth session from request or incoming Next.js headers.
 * Always derives identity from server-verified session data, never from client payloads.
 */
export async function getAuthenticatedSession(
  requestHeaders?: Headers,
  authInstance?: AppAuth,
): Promise<AuthenticatedSession | null> {
  const resolvedHeaders = requestHeaders ?? (await headers());
  if (
    !authInstance &&
    (!process.env.DATABASE_URL || !getSessionCookie(resolvedHeaders))
  ) {
    return null;
  }

  const resolvedAuth = authInstance ?? getAuth();
  const sessionData = await resolvedAuth.api.getSession({
    headers: resolvedHeaders,
    query: { disableCookieCache: true },
  });

  if (!sessionData?.user || !sessionData.session) {
    return null;
  }

  return {
    sessionId: sessionData.session.id,
    user: {
      id: sessionData.user.id,
      email: sessionData.user.email,
      displayName: sessionData.user.name ?? null,
      image: sessionData.user.image ?? null,
    },
  };
}

/**
 * Enforces an authenticated Better Auth session on protected routes and APIs.
 * Throws ApiHttpError(401) when no valid session exists.
 */
export async function requireAuthenticatedUser(
  requestHeaders?: Headers,
  authInstance?: AppAuth,
): Promise<AuthenticatedSession> {
  const session = await getAuthenticatedSession(requestHeaders, authInstance);
  if (!session) {
    throw new ApiHttpError(
      401,
      "UNAUTHORIZED",
      "Sesi tidak ditemukan atau sudah berakhir. Silakan masuk terlebih dahulu.",
    );
  }
  return session;
}
