import { beforeEach, describe, expect, it, vi } from "vitest";
import { AppApiError } from "@/server/http";

const USER_A = "11111111-1111-4111-8111-111111111111";

const mockRequireUser = vi.fn();
const mockGetSettings = vi.fn();
const mockUpdateSettings = vi.fn();

vi.mock("@/server/auth", () => ({
  requireAuthenticatedUser: () => mockRequireUser(),
}));

vi.mock("@/server/settings", () => ({
  createUserSettingsService: vi.fn(async () => ({
    getAccountSettings: mockGetSettings,
    updateAccountSettings: mockUpdateSettings,
  })),
}));

import { GET, PATCH } from "./route";

describe("/api/settings route handler", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockRequireUser.mockResolvedValue({
      id: USER_A,
      email: "user@example.com",
      display_name: "User",
    });
  });

  it("rejects unauthenticated GET and returns 200 payload for authenticated user", async () => {
    mockRequireUser.mockRejectedValueOnce(
      new AppApiError("UNAUTHORIZED", "Login diperlukan.", 401),
    );
    const unauth = await GET();
    expect(unauth.status).toBe(401);

    mockGetSettings.mockResolvedValueOnce({
      profile: { id: USER_A, email: "user@example.com", display_name: "User" },
      settings: { user_id: USER_A, theme: "light", auto_save_results: false },
      usage: {
        used_bytes: 0,
        storage_quota_bytes: 262_144_000,
        preset_count: 0,
        max_presets: 20,
      },
    });
    const ok = await GET();
    expect(ok.status).toBe(200);
    const data = await ok.json();
    expect(data.settings.theme).toBe("light");
    expect(data.usage.max_presets).toBe(20);
  });

  it("validates PATCH payload with Zod and propagates 404 for foreign watermark_id", async () => {
    const invalid = await PATCH(
      new Request("http://localhost/api/settings", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ default_opacity: 999 }),
      }),
    );
    expect(invalid.status).toBe(400);

    mockUpdateSettings.mockRejectedValueOnce(
      new AppApiError("PRESET_NOT_FOUND", "Preset tidak ditemukan.", 404),
    );
    const foreign = await PATCH(
      new Request("http://localhost/api/settings", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          default_watermark_id: "22222222-2222-4222-8222-222222222222",
        }),
      }),
    );
    expect(foreign.status).toBe(404);

    mockUpdateSettings.mockResolvedValueOnce({
      profile: { id: USER_A, email: "user@example.com", display_name: "Baru" },
      settings: { user_id: USER_A, theme: "dark", auto_save_results: true },
    });
    const ok = await PATCH(
      new Request("http://localhost/api/settings", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          display_name: "Baru",
          theme: "dark",
          auto_save_results: true,
        }),
      }),
    );
    expect(ok.status).toBe(200);
  });
});

