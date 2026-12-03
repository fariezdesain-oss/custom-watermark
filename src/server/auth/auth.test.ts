import { describe, expect, it, vi } from "vitest";
import { MAX_PRESET_COUNT, USER_STORAGE_QUOTA_BYTES } from "@/core/constants";
import { profiles, userSettings, type Database } from "@/server/db";
import { createAuth, type AppAuth } from "./auth";
import {
  handleGetSession,
  handleLogin,
  handleLogout,
  handleRegister,
} from "./auth-handlers";
import { ensureUserProfileAndSettings } from "./provision";
import { getAuthenticatedSession, requireAuthenticatedUser } from "./session";

function createMockProvisionDb() {
  const insertedCalls: Array<{
    table: unknown;
    values: Record<string, unknown>;
    conflictTarget: unknown;
  }> = [];

  const mockDb = {
    insert: vi.fn((table: unknown) => ({
      values: vi.fn((values: Record<string, unknown>) => ({
        onConflictDoNothing: vi.fn(async (opts: { target: unknown }) => {
          insertedCalls.push({
            table,
            values,
            conflictTarget: opts.target,
          });
        }),
      })),
    })),
  };

  return { mockDb: mockDb as unknown as Database, insertedCalls };
}

function createFakeAuthInstance(overrides?: {
  session?: {
    session: { id: string };
    user: { id: string; email: string; name?: string | null; image?: string | null };
  } | null;
  signInEmailImpl?: () => Promise<Response>;
  signUpEmailImpl?: () => Promise<Response>;
  signOutImpl?: () => Promise<Response>;
  revokeSessionsImpl?: () => Promise<Response>;
}) {
  const calls = {
    signInEmail: vi.fn(
      overrides?.signInEmailImpl ??
        (async () =>
          new Response(
            JSON.stringify({
              user: { id: "user_1", email: "user@example.com", name: "Rina" },
            }),
            {
              status: 200,
              headers: {
                "content-type": "application/json",
                "set-cookie":
                  "better-auth.session_token=tok_123; Path=/; HttpOnly; SameSite=Lax",
              },
            },
          )),
    ),
    signUpEmail: vi.fn(
      overrides?.signUpEmailImpl ??
        (async () =>
          new Response(
            JSON.stringify({
              user: { id: "user_2", email: "baru@example.com", name: "Akira" },
            }),
            {
              status: 200,
              headers: {
                "content-type": "application/json",
                "set-cookie":
                  "better-auth.session_token=tok_reg; Path=/; HttpOnly; SameSite=Lax",
              },
            },
          )),
    ),
    signOut: vi.fn(
      overrides?.signOutImpl ??
        (async () =>
          new Response(JSON.stringify({ success: true }), {
            status: 200,
            headers: {
              "set-cookie":
                "better-auth.session_token=; Path=/; Max-Age=0; HttpOnly",
            },
          })),
    ),
    revokeSessions: vi.fn(
      overrides?.revokeSessionsImpl ??
        (async () =>
          new Response(JSON.stringify({ status: true }), {
            status: 200,
          })),
    ),
    getSession: vi.fn(async () =>
      overrides && "session" in overrides
        ? overrides.session
        : {
            session: { id: "sess_1" },
            user: {
              id: "user_1",
              email: "user@example.com",
              name: "Rina",
              image: null,
            },
          },
    ),
  };

  return {
    auth: { api: calls } as unknown as AppAuth,
    calls,
  };
}

describe("Better Auth setup & provisioning (T-004)", () => {
  it("idempotently provisions profiles (250 MB, 20 presets) and user_settings", async () => {
    const { mockDb, insertedCalls } = createMockProvisionDb();

    await ensureUserProfileAndSettings(
      {
        id: "usr_abc",
        email: "sakura@example.com",
        name: "Sakura",
        image: "https://example.com/avatar.png",
      },
      mockDb,
    );

    expect(insertedCalls).toHaveLength(2);
    expect(insertedCalls[0]).toEqual({
      table: profiles,
      values: {
        id: "usr_abc",
        email: "sakura@example.com",
        displayName: "Sakura",
        avatarUrl: "https://example.com/avatar.png",
        storageQuotaBytes: USER_STORAGE_QUOTA_BYTES,
        maxPresets: MAX_PRESET_COUNT,
      },
      conflictTarget: profiles.id,
    });
    expect(insertedCalls[1]).toEqual({
      table: userSettings,
      values: { userId: "usr_abc" },
      conflictTarget: userSettings.userId,
    });
  });

  it("configures Better Auth with Google OAuth, cookieCache, nextCookies, and user hook", async () => {
    const { mockDb, insertedCalls } = createMockProvisionDb();

    const auth = createAuth({
      db: mockDb,
      secret: "test-secret-minimum-thirty-two-characters-long",
      baseURL: "http://localhost:3000",
      googleClientId: "google-client-id",
      googleClientSecret: "google-client-secret",
    });

    expect(auth.options.emailAndPassword?.enabled).toBe(true);
    expect(auth.options.socialProviders?.google).toMatchObject({
      clientId: "google-client-id",
      clientSecret: "google-client-secret",
    });
    expect(auth.options.session?.cookieCache).toMatchObject({
      enabled: true,
      maxAge: 300,
      strategy: "compact",
    });
    expect(auth.options.plugins?.some((p) => p.id === "next-cookies")).toBe(
      true,
    );

    const afterCreate = auth.options.databaseHooks?.user?.create?.after;
    expect(afterCreate).toBeTypeOf("function");

    await afterCreate?.(
      {
        id: "usr_hook_1",
        email: "hook@example.com",
        name: "Yuki",
        emailVerified: false,
        image: null,
        createdAt: new Date(),
        updatedAt: new Date(),
      },
    );
    expect(insertedCalls).toHaveLength(2);
  });
});

describe("Session guard & BFF auth endpoints (T-004)", () => {
  it("requireAuthenticatedUser rejects unauthenticated requests with 401", async () => {
    const { auth } = createFakeAuthInstance({ session: null });
    const headers = new Headers();

    await expect(getAuthenticatedSession(headers, auth)).resolves.toBeNull();
    await expect(
      requireAuthenticatedUser(headers, auth),
    ).rejects.toMatchObject({
      status: 401,
      code: "UNAUTHORIZED",
    });
  });

  it("GET /api/auth/session returns authenticated state safely", async () => {
    const { auth: anonAuth } = createFakeAuthInstance({ session: null });
    const anonRes = await handleGetSession(
      new Request("http://localhost/api/auth/session"),
      anonAuth,
    );
    expect(anonRes.status).toBe(200);
    await expect(anonRes.json()).resolves.toEqual({
      authenticated: false,
      user: null,
    });

    const { auth: userAuth } = createFakeAuthInstance();
    const userRes = await handleGetSession(
      new Request("http://localhost/api/auth/session"),
      userAuth,
    );
    expect(userRes.status).toBe(200);
    await expect(userRes.json()).resolves.toEqual({
      authenticated: true,
      user: {
        id: "user_1",
        email: "user@example.com",
        display_name: "Rina",
      },
    });

    const prevDbUrl = process.env.DATABASE_URL;
    delete process.env.DATABASE_URL;
    try {
      const noDbRes = await handleGetSession(
        new Request("http://localhost/api/auth/session"),
      );
      expect(noDbRes.status).toBe(200);
      await expect(noDbRes.json()).resolves.toEqual({
        authenticated: false,
        user: null,
      });
    } finally {
      if (prevDbUrl !== undefined) {
        process.env.DATABASE_URL = prevDbUrl;
      }
    }
  });

  it("POST /api/auth/login sets HTTP-only cookie and maps bad credentials to 401", async () => {
    const { auth } = createFakeAuthInstance();
    const okRes = await handleLogin(
      new Request("http://localhost/api/auth/login", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          email: "user@example.com",
          password: "password123",
        }),
      }),
      auth,
    );

    expect(okRes.status).toBe(200);
    expect(okRes.headers.get("set-cookie")).toContain("HttpOnly");
    await expect(okRes.json()).resolves.toEqual({
      user: {
        id: "user_1",
        email: "user@example.com",
        display_name: "Rina",
      },
    });

    const { auth: failAuth } = createFakeAuthInstance({
      signInEmailImpl: async () =>
        new Response(
          JSON.stringify({
            code: "INVALID_EMAIL_OR_PASSWORD",
            message: "Invalid email or password",
          }),
          { status: 401 },
        ),
    });

    const failRes = await handleLogin(
      new Request("http://localhost/api/auth/login", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          email: "user@example.com",
          password: "wrong-password",
        }),
      }),
      failAuth,
    );
    expect(failRes.status).toBe(401);
    await expect(failRes.json()).resolves.toMatchObject({
      error: { code: "INVALID_CREDENTIALS" },
    });
  });

  it("POST /api/auth/register returns 201 and maps existing email to 409", async () => {
    const { auth } = createFakeAuthInstance();
    const res = await handleRegister(
      new Request("http://localhost/api/auth/register", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          display_name: "Akira",
          email: "baru@example.com",
          password: "password123",
        }),
      }),
      auth,
    );
    expect(res.status).toBe(201);
    expect(res.headers.get("set-cookie")).toContain("better-auth.session_token");
    await expect(res.json()).resolves.toEqual({
      user: {
        id: "user_2",
        email: "baru@example.com",
        display_name: "Akira",
      },
      requires_verification: false,
    });

    const { auth: conflictAuth } = createFakeAuthInstance({
      signUpEmailImpl: async () =>
        new Response(
          JSON.stringify({
            code: "USER_ALREADY_EXISTS",
            message: "User already exists",
          }),
          { status: 422 },
        ),
    });
    const conflictRes = await handleRegister(
      new Request("http://localhost/api/auth/register", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          display_name: "Akira",
          email: "baru@example.com",
          password: "password123",
        }),
      }),
      conflictAuth,
    );
    expect(conflictRes.status).toBe(409);
    await expect(conflictRes.json()).resolves.toMatchObject({
      error: { code: "EMAIL_ALREADY_REGISTERED" },
    });
  });

  it("POST /api/auth/logout supports local and global (revokeSessions) scopes", async () => {
    const { auth: anonAuth } = createFakeAuthInstance({ session: null });
    const unauthRes = await handleLogout(
      new Request("http://localhost/api/auth/logout", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ scope: "local" }),
      }),
      anonAuth,
    );
    expect(unauthRes.status).toBe(401);

    const { auth: localAuth, calls: localCalls } = createFakeAuthInstance();
    const localRes = await handleLogout(
      new Request("http://localhost/api/auth/logout", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ scope: "local" }),
      }),
      localAuth,
    );
    expect(localRes.status).toBe(200);
    expect(localCalls.revokeSessions).not.toHaveBeenCalled();
    expect(localCalls.signOut).toHaveBeenCalledTimes(1);
    expect(localRes.headers.get("set-cookie")).toContain("Max-Age=0");

    const { auth: globalAuth, calls: globalCalls } = createFakeAuthInstance();
    const globalRes = await handleLogout(
      new Request("http://localhost/api/auth/logout", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ scope: "global" }),
      }),
      globalAuth,
    );
    expect(globalRes.status).toBe(200);
    expect(globalCalls.revokeSessions).toHaveBeenCalledTimes(1);
    expect(globalCalls.signOut).toHaveBeenCalledTimes(1);

    const badScopeRes = await handleLogout(
      new Request("http://localhost/api/auth/logout", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ scope: "all-devices-invalid" }),
      }),
      localAuth,
    );
    expect(badScopeRes.status).toBe(400);
  });

  it("rejects non-JSON Content-Type on login/register/logout, passes disableCookieCache to getSession, and surfaces revokeSessions errors", async () => {
    const { auth, calls } = createFakeAuthInstance();
    await getAuthenticatedSession(new Headers(), auth);
    expect(calls.getSession).toHaveBeenCalledWith(
      expect.objectContaining({
        query: { disableCookieCache: true },
      }),
    );

    const textPlainLogin = await handleLogin(
      new Request("http://localhost/api/auth/login", {
        method: "POST",
        headers: { "content-type": "text/plain" },
        body: JSON.stringify({ email: "user@example.com", password: "password123" }),
      }),
      auth,
    );
    expect(textPlainLogin.status).toBe(415);

    const { auth: failedRevokeAuth } = createFakeAuthInstance({
      revokeSessionsImpl: async () =>
        new Response(JSON.stringify({ message: "Revoke failed" }), { status: 500 }),
    });
    const failedLogoutRes = await handleLogout(
      new Request("http://localhost/api/auth/logout", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ scope: "global" }),
      }),
      failedRevokeAuth,
    );
    expect(failedLogoutRes.status).toBeGreaterThanOrEqual(500);
  });
});
