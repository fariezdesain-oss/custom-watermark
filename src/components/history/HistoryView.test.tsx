// @vitest-environment jsdom
import React, { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ThemeProvider } from "@/components/ui/ThemeProvider";
import { HistoryView } from "./HistoryView";

const mockPush = vi.fn();

vi.mock("next/navigation", () => ({
  useRouter: () => ({
    push: mockPush,
    refresh: vi.fn(),
  }),
}));

describe("HistoryView (/history UI)", () => {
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

  it("renders nav active Riwayat, 250 MB quota meter, pink filter bar, snapshots, and orange days_remaining badges", async () => {
    await act(async () => {
      root.render(
        <ThemeProvider>
          <HistoryView isAuthenticated={false} />
        </ThemeProvider>,
      );
    });

    const activeNav = container.querySelector('.cw-nav-link[aria-current="page"]');
    expect(activeNav?.textContent).toBe("Riwayat");
    expect(container.textContent).toContain("68 MB / 250 MB terpakai");
    expect(container.querySelector(".cw-filter-bar")).not.toBeNull();
    expect(container.textContent).toContain("Sisa 28 hari");
    expect(container.textContent).toContain("Sisa 3 hari");
    expect(container.querySelectorAll(".nb-badge--orange").length).toBeGreaterThanOrEqual(
      1,
    );
    expect(container.textContent).toContain("Snapshot Konfigurasi:");
    expect(container.textContent).toContain("Durasi 01:42");
  });

  it("filters cards by media_type radio and opens .vk-confirm modal on delete", async () => {
    await act(async () => {
      root.render(
        <ThemeProvider>
          <HistoryView
            isAuthenticated
            skipInitialFetch
            initialItems={[
              {
                id: "11111111-1111-4111-8111-111111111111",
                media_type: "image",
                original_filename: "produk-a.jpg",
                output_format: "jpg",
                file_size_bytes: 2 * 1024 * 1024,
                width: 1200,
                height: 800,
                duration_seconds: null,
                config_snapshot: {
                  mode: "single",
                  positionPreset: "bottom-right",
                  xRatio: 0.85,
                  yRatio: 0.85,
                  scalePercent: 20,
                  opacity: 80,
                  marginPercent: 4,
                  rotationDeg: 0,
                  tileSpacingPercent: 25,
                },
                thumbnail_url: "https://example.test/thumb.webp",
                created_at: "2026-11-29T10:00:00.000Z",
                expires_at: "2026-12-29T10:00:00.000Z",
                days_remaining: 30,
              },
              {
                id: "22222222-2222-4222-8222-222222222222",
                media_type: "video",
                original_filename: "video-b.mp4",
                output_format: "mp4",
                file_size_bytes: 10 * 1024 * 1024,
                width: 1920,
                height: 1080,
                duration_seconds: 65,
                config_snapshot: {
                  mode: "single",
                  positionPreset: "center",
                  xRatio: 0.5,
                  yRatio: 0.5,
                  scalePercent: 25,
                  opacity: 90,
                  marginPercent: 5,
                  rotationDeg: 0,
                  tileSpacingPercent: 25,
                },
                thumbnail_url: null,
                created_at: "2026-11-29T10:00:00.000Z",
                expires_at: "2026-12-29T10:00:00.000Z",
                days_remaining: 30,
              },
            ]}
            initialUsage={{
              used_bytes: 12 * 1024 * 1024,
              storage_quota_bytes: 250 * 1024 * 1024,
              preset_count: 1,
              max_presets: 20,
            }}
          />
        </ThemeProvider>,
      );
    });

    const videoRadio = container.querySelector(
      'input[name="filter-media"][value="video"]',
    ) as HTMLInputElement | null;
    await act(async () => {
      videoRadio?.click();
    });
    expect(container.textContent).toContain("video-b.mp4");
    expect(container.textContent).not.toContain("produk-a.jpg");

    const delBtn = Array.from(container.querySelectorAll("button")).find(
      (b) => b.textContent?.trim() === "Hapus",
    );
    await act(async () => {
      delBtn?.click();
    });
    expect(document.body.querySelector(".vk-confirm")).not.toBeNull();
    expect(document.body.textContent).toContain('Hapus Hasil "video-b.mp4"?');
    expect(document.body.textContent).toContain("Batal");
  });
});
