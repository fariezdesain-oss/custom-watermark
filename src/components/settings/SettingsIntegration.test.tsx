// @vitest-environment jsdom
import React, { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ThemeProvider } from "@/components/ui/ThemeProvider";
import { ImageEditorClient } from "@/components/editor/ImageEditorClient";
import { SettingsView } from "./SettingsView";

const mockPush = vi.fn();
const mockRefresh = vi.fn();

vi.mock("next/navigation", () => ({
  useRouter: () => ({
    push: mockPush,
    refresh: mockRefresh,
  }),
}));

describe("T-026: /settings Integration, Theme Sync, Editor Defaults & Logout", () => {
  let container: HTMLDivElement;
  let root: Root;

  beforeEach(() => {
    (globalThis as Record<string, unknown>).IS_REACT_ACT_ENVIRONMENT = true;
    container = document.createElement("div");
    document.body.appendChild(container);
    root = createRoot(container);
    window.localStorage.clear();
    mockPush.mockClear();
    mockRefresh.mockClear();
  });

  afterEach(async () => {
    await act(async () => {
      root.unmount();
    });
    container.remove();
    vi.restoreAllMocks();
  });

  it("saves profile + default watermark settings via PATCH /api/settings, syncs .cw-theme-switch to localStorage & API, and logs out local/global", async () => {
    const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      if (url === "/api/settings" && init?.method === "PATCH") {
        return new Response(
          JSON.stringify({
            profile: { display_name: "Studio Baru" },
            settings: { theme: "dark" },
          }),
          { status: 200 },
        );
      }
      if (url === "/api/auth/logout") {
        return new Response(JSON.stringify({ ok: true }), { status: 200 });
      }
      return new Response(JSON.stringify({ items: [], usage: {} }), { status: 200 });
    });
    vi.stubGlobal("fetch", fetchMock);

    await act(async () => {
      root.render(
        <ThemeProvider>
          <SettingsView isAuthenticated />
        </ThemeProvider>,
      );
    });

    // 1. Toggle topbar .cw-theme-switch -> syncs localStorage & PATCH /api/settings
    const themeSwitch = container.querySelector(
      ".cw-theme-input",
    ) as HTMLInputElement | null;
    await act(async () => {
      themeSwitch?.click();
    });
    expect(window.localStorage.getItem("cw-theme")).toBe("dark");
    expect(fetchMock).toHaveBeenCalledWith(
      "/api/settings",
      expect.objectContaining({
        method: "PATCH",
        body: JSON.stringify({ theme: "dark" }),
      }),
    );

    // 2. Submit settings form -> PATCH /api/settings + success box
    const form = container.querySelector("form");
    await act(async () => {
      form?.dispatchEvent(
        new Event("submit", { bubbles: true, cancelable: true }),
      );
      await Promise.resolve();
      await Promise.resolve();
    });
    expect(
      container.querySelector('.cw-state-box[data-state="success"]')?.textContent,
    ).toContain("Pengaturan Default Tersimpan");

    // 3. Logout Perangkat Ini (local) -> redirects to /login
    const localLogoutBtn = Array.from(container.querySelectorAll("button")).find(
      (b) => b.textContent?.trim() === "Logout Perangkat Ini",
    );
    await act(async () => {
      localLogoutBtn?.click();
      await Promise.resolve();
      await Promise.resolve();
    });
    expect(fetchMock).toHaveBeenCalledWith(
      "/api/auth/logout",
      expect.objectContaining({
        method: "POST",
        body: JSON.stringify({ scope: "local" }),
      }),
    );
    expect(mockPush).toHaveBeenCalledWith("/login");

    // 4. Logout Semua Perangkat (global) via .vk-confirm modal -> redirects to /login
    const logoutAllBtn = Array.from(container.querySelectorAll("button")).find(
      (b) => b.textContent?.trim() === "Logout Semua Perangkat",
    );
    await act(async () => {
      logoutAllBtn?.click();
    });
    const confirmGlobalBtn = Array.from(
      document.body.querySelectorAll(".vk-confirm button"),
    ).find((b) => b.textContent?.trim() === "Logout Semua Perangkat") as
      | HTMLButtonElement
      | undefined;
    await act(async () => {
      confirmGlobalBtn?.click();
      await Promise.resolve();
      await Promise.resolve();
    });
    expect(fetchMock).toHaveBeenCalledWith(
      "/api/auth/logout",
      expect.objectContaining({
        method: "POST",
        body: JSON.stringify({ scope: "global" }),
      }),
    );
  });

  it("auto-loads initialConfig on /editor and saves current editor config on Jadikan Pengaturan Default", async () => {
    const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      if (url === "/api/settings" && init?.method === "PATCH") {
        return new Response(JSON.stringify({ ok: true }), { status: 200 });
      }
      return new Response(JSON.stringify({ items: [], usage: {} }), { status: 200 });
    });
    vi.stubGlobal("fetch", fetchMock);

    await act(async () => {
      root.render(
        <ThemeProvider>
          <ImageEditorClient
            isAuthenticated
            initialConfig={{
              mode: "tiling",
              positionPreset: "center",
              xRatio: 0.5,
              yRatio: 0.5,
              scalePercent: 34,
              opacity: 62,
              marginPercent: 6,
              rotationDeg: -45,
              tileSpacingPercent: 30,
            }}
            initialFormat="webp"
          />
        </ThemeProvider>,
      );
    });

    const tilingRadio = container.querySelector(
      'input[name="wm-mode"][value="tiling"]',
    ) as HTMLInputElement | null;
    expect(tilingRadio?.checked).toBe(true);
    expect(container.textContent).toContain("62%");

    const makeDefaultBtn = Array.from(container.querySelectorAll("button")).find(
      (b) => b.textContent?.trim() === "Jadikan Pengaturan Default",
    );
    await act(async () => {
      makeDefaultBtn?.click();
      await Promise.resolve();
      await Promise.resolve();
    });

    expect(fetchMock).toHaveBeenCalledWith(
      "/api/settings",
      expect.objectContaining({
        method: "PATCH",
        body: expect.stringContaining('"default_image_format":"webp"'),
      }),
    );
    expect(container.textContent).toContain(
      "berhasil disimpan sebagai Pengaturan Default akun",
    );
  });
});

