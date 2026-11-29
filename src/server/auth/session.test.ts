import { describe, expect, it, vi } from "vitest";
import {
  AuthSessionService,
  sanitizeNextRedirectPath,
  type AuthAdapter,
} from "./session";

function createFakeAuthAdapter(overrides: Partial<AuthAdapter> = {}): AuthAdapter {
  return {
    getUser: vi.fn(async () => ({ user: null, error: null })),
    signInWithPassword: vi.fn(async () => ({ user: null, error: null })),
    signUp: vi.fn(async () => ({ user: null, hasSession: false, error: null })),
    signOut: vi.fn(async () => ({ error: null })),
    exchangeCodeForSession: vi.fn(async () => ({ error: null })),
    ...overrides,
  };
}

describe("AuthSessionService (T-004)", () => {
  it("extracts verified user_id from session and throws 401 when unauthenticated", async () => {
    const anonService = new AuthSessionService(createFakeAuthAdapter());
    await expect(anonService.requireAuthenticatedUser()).rejects.toMatchObject({
      code: "UNAUTHORIZED",
      status: 401,
    });

    const authedService = new AuthSessionService(
      createFakeAuthAdapter({
        getUser: async () => ({
          user: {
            id: "11111111-1111-4111-8111-111111111111",
            email: "user@example.com",
            display_name: "Budi",
          },
          error: null,
        }),
      })
    );

    const user = await authedService.requireAuthenticatedUser();
    expect(user).toEqual({
      id: "11111111-1111-4111-8111-111111111111",
      email: "user@example.com",
      display_name: "Budi",
    });
  });

  it("supports both local and global logout scopes", async () => {
    const signOut = vi.fn(async () => ({ error: null }));
    const service = new AuthSessionService(
      createFakeAuthAdapter({
        getUser: async () => ({
          user: {
            id: "11111111-1111-4111-8111-111111111111",
            email: "user@example.com",
            display_name: null,
          },
          error: null,
        }),
        signOut,
      })
    );

    await service.logout("local");
    await service.logout("global");

    expect(signOut).toHaveBeenNthCalledWith(1, "local");
    expect(signOut).toHaveBeenNthCalledWith(2, "global");
  });

  it("maps invalid credentials and duplicate email errors to Indonesian envelope codes", async () => {
    const badLogin = new AuthSessionService(
      createFakeAuthAdapter({
        signInWithPassword: async () => ({
          user: null,
          error: { message: "Invalid login credentials", status: 400 },
        }),
      })
    );

    await expect(
      badLogin.loginWithPassword({ email: "a@b.com", password: "password123" })
    ).rejects.toMatchObject({
      code: "INVALID_CREDENTIALS",
      status: 401,
    });

    const dupRegister = new AuthSessionService(
      createFakeAuthAdapter({
        signUp: async () => ({
          user: null,
          hasSession: false,
          error: { message: "User already registered", status: 422 },
        }),
      })
    );

    await expect(
      dupRegister.registerWithPassword({
        display_name: "Budi",
        email: "a@b.com",
        password: "password123",
      })
    ).rejects.toMatchObject({
      code: "EMAIL_ALREADY_REGISTERED",
      status: 409,
    });
  });

  it("sanitizes OAuth callback redirect paths to prevent open redirects", () => {
    expect(sanitizeNextRedirectPath("/editor")).toBe("/editor");
    expect(sanitizeNextRedirectPath("/presets?tab=1")).toBe("/presets?tab=1");
    expect(sanitizeNextRedirectPath("//evil.com")).toBe("/editor");
    expect(sanitizeNextRedirectPath("https://evil.com")).toBe("/editor");
    expect(sanitizeNextRedirectPath(null)).toBe("/editor");
  });
});

