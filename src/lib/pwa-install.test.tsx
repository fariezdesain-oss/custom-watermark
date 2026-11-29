// @vitest-environment jsdom
import React, { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import manifest from "@/app/manifest";
import { ThemeProvider } from "@/components/ui/ThemeProvider";
import { SettingsView } from "@/components/settings/SettingsView";

vi.mock("next/navigation", () => ({
  useRouter: () => ({
    push: vi.fn(),
    refresh: vi.fn(),
  }),
}));

describe("T-027: PWA Manifest, Icons & beforeinstallprompt Flow", () => {
  let container: HTMLDivElement;
  let root: Root;

  beforeEach(() => {
    (globalThis as Record<string, unknown>).IS_REACT_ACT_ENVIRONMENT = true;
    container = document.createElement("div");
    document.body.appendChild(container);
    root = createRoot(container);
  });

  afterEach(async () => {
    await act(async () => {
      root.unmount();
    });
    container.remove();
    vi.restoreAllMocks();
  });

  it("emits valid standalone manifest with 192 & 512 maskable icons", () => {
    const m = manifest();
    expect(m.name).toBe("Custom Watermark");
    expect(m.display).toBe("standalone");
    expect(m.theme_color).toBe("#2BFF88");
    const icons = m.icons ?? [];
    expect(
      icons.some((i) => i.sizes === "192x192" && i.purpose === "maskable"),
    ).toBe(true);
    expect(
      icons.some((i) => i.sizes === "512x512" && i.purpose === "maskable"),
    ).toBe(true);
  });

  it("connects beforeinstallprompt event and shows manual instructions fallback in /settings", async () => {
    await act(async () => {
      root.render(
        <ThemeProvider>
          <SettingsView isAuthenticated={false} />
        </ThemeProvider>,
      );
    });

    const installBtn = Array.from(container.querySelectorAll("button")).find(
      (b) => b.textContent?.includes("Install Aplikasi PWA"),
    );
    expect(installBtn).toBeDefined();

    // Without beforeinstallprompt -> manual guidance
    await act(async () => {
      installBtn?.click();
      await Promise.resolve();
    });
    expect(container.textContent).toContain("Tambahkan ke Layar Utama");

    // Dispatch beforeinstallprompt event -> invokes prompt() and updates to installed
    const promptSpy = vi.fn(async () => undefined);
    const installEvent = new Event("beforeinstallprompt") as Event & {
      prompt: () => Promise<void>;
      userChoice: Promise<{ outcome: "accepted" | "dismissed"; platform: string }>;
    };
    installEvent.prompt = promptSpy;
    installEvent.userChoice = Promise.resolve({
      outcome: "accepted",
      platform: "web",
    });

    await act(async () => {
      window.dispatchEvent(installEvent);
    });
    await act(async () => {
      installBtn?.click();
      await Promise.resolve();
      await Promise.resolve();
    });

    expect(promptSpy).toHaveBeenCalledTimes(1);
    expect(container.textContent).toContain("Aplikasi Sudah Terpasang");
  });
});

