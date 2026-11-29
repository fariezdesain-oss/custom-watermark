// @vitest-environment jsdom
import React, { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ThemeProvider } from "@/components/ui/ThemeProvider";
import { SettingsView } from "./SettingsView";

const mockPush = vi.fn();

vi.mock("next/navigation", () => ({
  useRouter: () => ({
    push: mockPush,
    refresh: vi.fn(),
  }),
}));

describe("SettingsView (/settings UI)", () => {
  let container: HTMLDivElement;
  let root: Root;

  beforeEach(() => {
    (globalThis as Record<string, unknown>).IS_REACT_ACT_ENVIRONMENT = true;
    container = document.createElement("div");
    document.body.appendChild(container);
    root = createRoot(container);
    mockPush.mockClear();
  });

  afterEach(async () => {
    await act(async () => {
      root.unmount();
    });
    container.remove();
    vi.restoreAllMocks();
  });

  it("renders nav active Pengaturan (green), profile/quota card, green default form, PWA/FFmpeg cache controls, and pink session card", async () => {
    await act(async () => {
      root.render(
        <ThemeProvider>
          <SettingsView isAuthenticated={false} />
        </ThemeProvider>,
      );
    });

    const activeNav = container.querySelector('.cw-nav-link[aria-current="page"]');
    expect(activeNav?.textContent).toBe("Pengaturan");
    expect(container.textContent).toContain("68 MB / 250 MB");
    expect(container.textContent).toContain("3 / 20 preset");
    expect(container.querySelector(".nb-card__head--green")?.textContent).toContain(
      "Pengaturan Default Watermark",
    );
    expect(container.querySelector(".nb-card__head--pink")?.textContent).toContain(
      "Keamanan Session",
    );
    expect(container.textContent).toContain("Install Aplikasi PWA");
    expect(container.textContent).toContain("Segarkan Cache Engine");
  });

  it("opens .vk-confirm modal on Logout Semua Perangkat with Batal button and syncs theme selector", async () => {
    await act(async () => {
      root.render(
        <ThemeProvider>
          <SettingsView isAuthenticated />
        </ThemeProvider>,
      );
    });

    const darkRadio = container.querySelector(
      'input[name="app-theme"][value="dark"]',
    ) as HTMLInputElement | null;
    await act(async () => {
      darkRadio?.click();
    });
    expect(document.documentElement.dataset.theme).toBe("dark");

    const logoutAllBtn = Array.from(container.querySelectorAll("button")).find(
      (b) => b.textContent?.trim() === "Logout Semua Perangkat",
    );
    await act(async () => {
      logoutAllBtn?.click();
    });
    expect(document.body.querySelector(".vk-confirm")).not.toBeNull();
    expect(document.body.textContent).toContain(
      "Logout dari Semua Perangkat?",
    );
    expect(document.body.textContent).toContain("Batal");
  });
});

