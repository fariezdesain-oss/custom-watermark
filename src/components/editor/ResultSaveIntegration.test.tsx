// @vitest-environment jsdom
import React, { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { DEFAULT_WATERMARK_CONFIG } from "@/core/domain";
import { ThemeProvider } from "@/components/ui/ThemeProvider";
import { HistoryView } from "@/components/history/HistoryView";
import { ImageEditorClient } from "./ImageEditorClient";

const mockPush = vi.fn();

vi.mock("next/navigation", () => ({
  useRouter: () => ({
    push: mockPush,
    refresh: vi.fn(),
  }),
}));

vi.mock("@/core/media/canvas-engine", async (importOriginal) => {
  const original =
    await importOriginal<typeof import("@/core/media/canvas-engine")>();
  return {
    ...original,
    readImageDimensions: vi.fn(async () => ({ width: 800, height: 600 })),
    renderWatermarkedImage: vi.fn(async () => ({
      blob: new Blob(["rendered-png"], { type: "image/png" }),
      width: 800,
      height: 600,
    })),
    generateThumbnailWebP: vi.fn(async () => ({
      blob: new Blob(["thumb-webp"], { type: "image/webp" }),
      width: 400,
      height: 300,
    })),
  };
});

describe("T-023: Save Result, History Download/Delete & Reuse Settings", () => {
  let container: HTMLDivElement;
  let root: Root;

  beforeEach(() => {
    (globalThis as Record<string, unknown>).IS_REACT_ACT_ENVIRONMENT = true;
    container = document.createElement("div");
    document.body.appendChild(container);
    root = createRoot(container);
    mockPush.mockClear();
    window.sessionStorage.clear();

    if (!URL.createObjectURL) {
      URL.createObjectURL = vi.fn(() => "blob:mock-url");
    } else {
      vi.spyOn(URL, "createObjectURL").mockReturnValue("blob:mock-url");
    }
    if (!URL.revokeObjectURL) {
      URL.revokeObjectURL = vi.fn();
    } else {
      vi.spyOn(URL, "revokeObjectURL").mockImplementation(() => {});
    }
  });

  afterEach(async () => {
    await act(async () => {
      root.unmount();
    });
    container.remove();
    window.history.replaceState({}, "", "/");
    vi.restoreAllMocks();
  });

  it("uploads result + WebP 400px thumbnail via presign/PUT/confirm and preserves local download even when quota is full (409)", async () => {
    let presignCount = 0;
    const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      if (url === "/api/watermarks") {
        return new Response(
          JSON.stringify({
            items: [],
            usage: {
              used_bytes: 0,
              storage_quota_bytes: 262_144_000,
              preset_count: 0,
              max_presets: 20,
            },
          }),
          { status: 200 },
        );
      }
      if (url === "/api/results/presign") {
        presignCount += 1;
        if (presignCount === 2) {
          return new Response(
            JSON.stringify({
              error: {
                code: "STORAGE_QUOTA_EXCEEDED",
                message: "Kuota penyimpanan akun 250 MB penuh.",
              },
            }),
            { status: 409 },
          );
        }
        return new Response(
          JSON.stringify({
            result_id: "11111111-1111-4111-8111-111111111111",
            storage_key: "results/u/11111111-1111-4111-8111-111111111111.png",
            upload_url: "https://r2.example.test/put/main",
            thumbnail_storage_key:
              "thumbnails/u/11111111-1111-4111-8111-111111111111.webp",
            thumbnail_upload_url: "https://r2.example.test/put/thumb",
            expires_in_seconds: 600,
          }),
          { status: 200 },
        );
      }
      if (
        url === "https://r2.example.test/put/main" ||
        url === "https://r2.example.test/put/thumb"
      ) {
        return new Response(null, { status: 200 });
      }
      if (url === "/api/results/confirm" && init?.method === "POST") {
        return new Response(
          JSON.stringify({
            item: {
              id: "11111111-1111-4111-8111-111111111111",
              original_filename: "foto.jpg",
              days_remaining: 30,
            },
            usage: {
              used_bytes: 12,
              storage_quota_bytes: 262_144_000,
              preset_count: 0,
              max_presets: 20,
            },
          }),
          { status: 201 },
        );
      }
      return new Response(null, { status: 200 });
    });
    vi.stubGlobal("fetch", fetchMock);

    await act(async () => {
      root.render(
        <ThemeProvider>
          <ImageEditorClient isAuthenticated initialAutoSave />
        </ThemeProvider>,
      );
    });

    const sourceInput = container.querySelector(
      "#upload-media-gambar",
    ) as HTMLInputElement;
    const wmInput = container.querySelector(
      "#upload-wm-custom",
    ) as HTMLInputElement;

    const imgFile = new File(["img"], "foto.jpg", { type: "image/jpeg" });
    const wmFile = new File(["wm"], "logo.png", { type: "image/png" });

    Object.defineProperty(sourceInput, "files", {
      value: [imgFile],
      configurable: true,
    });
    Object.defineProperty(wmInput, "files", {
      value: [wmFile],
      configurable: true,
    });

    await act(async () => {
      sourceInput.dispatchEvent(new Event("change", { bubbles: true }));
      wmInput.dispatchEvent(new Event("change", { bubbles: true }));
      await Promise.resolve();
      await Promise.resolve();
    });

    const exportBtn = Array.from(container.querySelectorAll("button")).find(
      (b) => b.textContent?.trim() === "Export & Download",
    );
    await act(async () => {
      exportBtn?.click();
      await Promise.resolve();
      await Promise.resolve();
      await Promise.resolve();
    });

    expect(fetchMock).toHaveBeenCalledWith(
      "https://r2.example.test/put/thumb",
      expect.objectContaining({ method: "PUT" }),
    );
    expect(container.textContent).toContain(
      "otomatis disimpan ke Riwayat 30 hari",
    );

    // Second click triggers 409 quota error while preserving local download
    await act(async () => {
      exportBtn?.click();
      await Promise.resolve();
      await Promise.resolve();
    });
    expect(container.textContent).toContain("Unduhan lokal berhasil");
    expect(container.textContent).toContain("Kuota penyimpanan akun 250 MB penuh");
  });

  it("handles Unduh Ulang, Hapus (freeing quota), and Pakai Pengaturan into ImageEditorClient", async () => {
    const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      if (url.endsWith("/download")) {
        return new Response(
          JSON.stringify({
            download_url: "https://signed.example.test/file.png",
            filename: "produk-a-watermark.png",
            expires_in_seconds: 600,
          }),
          { status: 200 },
        );
      }
      if (init?.method === "DELETE") {
        return new Response(
          JSON.stringify({
            deleted_id: "11111111-1111-4111-8111-111111111111",
            usage: {
              used_bytes: 0,
              storage_quota_bytes: 250 * 1024 * 1024,
              preset_count: 0,
              max_presets: 20,
            },
          }),
          { status: 200 },
        );
      }
      return new Response(JSON.stringify({ items: [], usage: {} }), { status: 200 });
    });
    vi.stubGlobal("fetch", fetchMock);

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
                output_format: "png",
                file_size_bytes: 5 * 1024 * 1024,
                width: 1200,
                height: 800,
                duration_seconds: null,
                config_snapshot: {
                  ...DEFAULT_WATERMARK_CONFIG,
                  mode: "tiling",
                  tileSpacingPercent: 32,
                  scalePercent: 18,
                  opacity: 55,
                  rotationDeg: -30,
                },
                thumbnail_url: "https://signed.example.test/thumb.webp",
                created_at: "2026-11-29T10:00:00.000Z",
                expires_at: "2026-12-29T10:00:00.000Z",
                days_remaining: 30,
              },
            ]}
            initialUsage={{
              used_bytes: 5 * 1024 * 1024,
              storage_quota_bytes: 250 * 1024 * 1024,
              preset_count: 0,
              max_presets: 20,
            }}
          />
        </ThemeProvider>,
      );
    });

    const dlBtn = Array.from(container.querySelectorAll("button")).find(
      (b) => b.textContent?.trim() === "Unduh Ulang",
    );
    await act(async () => {
      dlBtn?.click();
      await Promise.resolve();
    });
    expect(container.textContent).toContain("Signed URL Unduhan Siap");

    const reuseBtn = Array.from(container.querySelectorAll("button")).find(
      (b) => b.textContent?.trim() === "Pakai Pengaturan",
    );
    await act(async () => {
      reuseBtn?.click();
    });
    expect(mockPush).toHaveBeenCalledWith("/editor?reuse=1");

    const delBtn = Array.from(container.querySelectorAll("button")).find(
      (b) => b.textContent?.trim() === "Hapus",
    );
    await act(async () => {
      delBtn?.click();
    });
    const confirmDel = Array.from(document.body.querySelectorAll("button")).find(
      (b) => b.textContent?.trim() === "Hapus Hasil",
    );
    await act(async () => {
      confirmDel?.click();
      await Promise.resolve();
      await Promise.resolve();
    });
    expect(container.textContent).toContain("0.0 MB / 250 MB terpakai");

    // Mount /editor?reuse=1 and confirm config_snapshot auto-hydrates
    window.history.replaceState({}, "", "/editor?reuse=1");
    await act(async () => {
      root.render(
        <ThemeProvider>
          <ImageEditorClient isAuthenticated={false} />
        </ThemeProvider>,
      );
    });
    const tilingRadio = container.querySelector(
      'input[name="wm-mode"][value="tiling"]',
    ) as HTMLInputElement | null;
    expect(tilingRadio?.checked).toBe(true);
    expect(container.textContent).toContain("55%");
    expect(container.textContent).toContain("-30 deg");
  });
});

