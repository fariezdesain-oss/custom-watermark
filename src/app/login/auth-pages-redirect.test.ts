import { beforeEach, describe, expect, it, vi } from "vitest";
import type { AuthenticatedSession } from "@/server/auth/session";

const { redirectMock, getAuthenticatedSessionMock } = vi.hoisted(() => ({
  redirectMock: vi.fn((url: string): never => {
    throw new Error(`NEXT_REDIRECT:${url}`);
  }),
  getAuthenticatedSessionMock: vi.fn<
    () => Promise<AuthenticatedSession | null>
  >(),
}));

vi.mock("next/navigation", () => ({
  redirect: redirectMock,
}));

vi.mock("@/server/auth/session", () => ({
  getAuthenticatedSession: getAuthenticatedSessionMock,
}));

import LoginPage from "./page";
import RegisterPage from "../register/page";

const MOCK_SESSION: AuthenticatedSession = {
  sessionId: "sess-1",
  user: {
    id: "usr-1",
    email: "rina@studio.id",
    displayName: "Rina",
    image: null,
  },
};

describe("Auth server pages redirect (P0-3)", () => {
  beforeEach(() => {
    redirectMock.mockClear();
    getAuthenticatedSessionMock.mockReset();
  });

  it("propagates NEXT_REDIRECT to sanitized nextPath on /login when authenticated", async () => {
    getAuthenticatedSessionMock.mockResolvedValueOnce(MOCK_SESSION);

    await expect(
      LoginPage({
        searchParams: Promise.resolve({ next: "/presets?guest=1&view=grid" }),
      }),
    ).rejects.toThrow("NEXT_REDIRECT:/presets?view=grid");

    expect(redirectMock).toHaveBeenCalledWith("/presets?view=grid");
  });

  it("propagates NEXT_REDIRECT to /editor on /register when authenticated", async () => {
    getAuthenticatedSessionMock.mockResolvedValueOnce(MOCK_SESSION);

    await expect(
      RegisterPage({
        searchParams: Promise.resolve({}),
      }),
    ).rejects.toThrow("NEXT_REDIRECT:/editor");

    expect(redirectMock).toHaveBeenCalledWith("/editor");
  });

  it("renders LoginPage and RegisterPage cleanly when getAuthenticatedSession throws", async () => {
    getAuthenticatedSessionMock.mockRejectedValueOnce(new Error("DB offline"));
    const loginEl = await LoginPage({
      searchParams: Promise.resolve({ next: "//evil.example" }),
    });
    expect(loginEl).toBeTruthy();
    expect(redirectMock).not.toHaveBeenCalled();

    getAuthenticatedSessionMock.mockRejectedValueOnce(new Error("DB offline"));
    const registerEl = await RegisterPage({
      searchParams: Promise.resolve({}),
    });
    expect(registerEl).toBeTruthy();
    expect(redirectMock).not.toHaveBeenCalled();
  });
});
