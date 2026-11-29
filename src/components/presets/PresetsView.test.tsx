// @vitest-environment jsdom
import React, { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { WatermarkPresetItem } from "@/core/domain";
import { ThemeProvider } from "@/components/ui/ThemeProvider";
import { PresetsView } from "./PresetsView";

vi.mock("next/navigation", () => ({
  useRouter: () => ({
    push: vi.fn(),
    refresh: vi.fn(),
  }),
}));

const SAMPLE_ITEMS: WatermarkPresetItem[] = [
  {
    id: "11111111-1111-4111-8111-111111111111",
    name: "Logo Toko Utama",
    mime_type: "image/png",
    file_size_bytes: 186 * 1024,
    width: 840,
    height: 340,
    is_default: true,
    preview_url: "https://example.test/logo.png",
    created_at: "2026-11-29T10:00:00.000Z",
  },
];

describe("PresetsView (/presets UI)", () => {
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

  it("renders nav active Preset Saya, quota meter 3/20, and sample preset cards in guest mode", async () => {
    await act(async () => {
      root.render(
        <ThemeProvider>
          <PresetsView isAuthenticated={false} />
        </ThemeProvider>,
      );
    });

    const activeNav = container.querySelector('.cw-nav-link[aria-current="page"]');
    expect(activeNav?.textContent).toBe("Preset Saya");
    expect(container.textContent).toContain("3 / 20 preset terpakai");
    expect(container.textContent).toContain("Preset Default");
    expect(container.querySelectorAll(".cw-checker.cw-preset-preview")).toHaveLength(
      3,
    );
  });

  it("renders empty state when authenticated user has no presets", async () => {
    await act(async () => {
      root.render(
        <ThemeProvider>
          <PresetsView
            isAuthenticated
            skipInitialFetch
            initialItems={[]}
            initialUsage={{
              used_bytes: 0,
              storage_quota_bytes: 262_144_000,
              preset_count: 0,
              max_presets: 20,
            }}
          />
        </ThemeProvider>,
      );
    });

    const emptyBox = container.querySelector('.cw-state-box[data-state="empty"]');
    expect(emptyBox).not.toBeNull();
    expect(emptyBox?.textContent).toContain("Unggah Preset Pertama");
  });

  it("opens rename modal & .vk-confirm delete modal with Batal button, and surfaces full-quota error box", async () => {
    await act(async () => {
      root.render(
        <ThemeProvider>
          <PresetsView
            isAuthenticated
            skipInitialFetch
            initialItems={SAMPLE_ITEMS}
            initialUsage={{
              used_bytes: 186 * 1024,
              storage_quota_bytes: 262_144_000,
              preset_count: 20,
              max_presets: 20,
            }}
          />
        </ThemeProvider>,
      );
    });

    const uploadBtn = Array.from(container.querySelectorAll("button")).find(
      (b) => b.textContent?.includes("Unggah Preset Baru"),
    );
    await act(async () => {
      uploadBtn?.click();
    });
    expect(
      container.querySelector('.cw-state-box[data-state="error"]')?.textContent,
    ).toContain("Kuota 20 Preset Sudah Penuh");

    const editBtn = Array.from(container.querySelectorAll("button")).find(
      (b) => b.textContent?.trim() === "Ubah",
    );
    await act(async () => {
      editBtn?.click();
    });
    expect(document.body.textContent).toContain("Ubah Detail Preset Watermark");
    expect(document.body.textContent).toContain("Batal");

    const cancelEditBtn = Array.from(document.body.querySelectorAll("button")).find(
      (b) => b.textContent?.trim() === "Batal",
    );
    await act(async () => {
      cancelEditBtn?.click();
    });

    const deleteBtn = Array.from(container.querySelectorAll("button")).find(
      (b) => b.textContent?.trim() === "Hapus",
    );
    await act(async () => {
      deleteBtn?.click();
    });
    expect(document.body.querySelector(".vk-confirm")).not.toBeNull();
    expect(document.body.textContent).toContain('Hapus Preset "Logo Toko Utama"?');
  });
});

