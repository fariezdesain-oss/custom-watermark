// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { DEFAULT_WATERMARK_CONFIG } from "@/core/domain/watermark-config";
import { USER_STORAGE_QUOTA_BYTES } from "@/core/constants";
import { HistoryWorkspace } from "./HistoryWorkspace";

vi.mock("next/navigation", () => ({
  usePathname: () => "/history",
  useRouter: () => ({ push: vi.fn(), replace: vi.fn() }),
}));

describe("HistoryWorkspace (/history) T-018", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  afterEach(() => {
    cleanup();
  });

  it("menampilkan kuota 250 MB, filter media, Pakai Pengaturan, Unduh Ulang, dan Hapus permanen", async () => {
    const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = typeof input === "string" ? input : input.toString();

      if (url.startsWith("/api/results/") && url.endsWith("/download")) {
        return new Response(
          JSON.stringify({
            download_url: "https://storage.local/download/signed.jpg",
            filename: "katalog-watermarked.jpg",
            expires_in_seconds: 600,
          }),
          { status: 200 },
        );
      }

      if (url.startsWith("/api/results/") && init?.method === "DELETE") {
        return new Response(
          JSON.stringify({
            deleted_id: "res-1",
            usage: {
              used_bytes: 10 * 1024 * 1024,
              storage_quota_bytes: USER_STORAGE_QUOTA_BYTES,
              preset_count: 1,
              max_presets: 20,
            },
          }),
          { status: 200 },
        );
      }

      return new Response(
        JSON.stringify({
          items: [
            {
              id: "res-1",
              watermark_id: "wm-preset-1",
              media_type: "image",
              original_filename: "katalog.jpg",
              output_format: "jpg",
              file_size_bytes: 5 * 1024 * 1024,
              width: 1200,
              height: 800,
              duration_seconds: null,
              config_snapshot: {
                ...DEFAULT_WATERMARK_CONFIG,
                opacity: 65,
              },
              thumbnail_url: "https://storage.local/thumb/res-1.webp",
              created_at: "2026-12-01T00:00:00Z",
              expires_at: "2026-12-31T00:00:00Z",
              days_remaining: 29,
            },
            {
              id: "res-2",
              watermark_id: null,
              media_type: "video",
              original_filename: "promo.mp4",
              output_format: "mp4",
              file_size_bytes: 10 * 1024 * 1024,
              width: 1920,
              height: 1080,
              duration_seconds: 24,
              config_snapshot: {
                ...DEFAULT_WATERMARK_CONFIG,
                mode: "tiling",
              },
              thumbnail_url: "",
              created_at: "2026-12-01T00:00:00Z",
              expires_at: "2026-12-27T00:00:00Z",
              days_remaining: 26,
            },
          ],
          total: 2,
          usage: {
            used_bytes: 15 * 1024 * 1024,
            storage_quota_bytes: USER_STORAGE_QUOTA_BYTES,
            preset_count: 1,
            max_presets: 20,
          },
        }),
        { status: 200 },
      );
    });

    vi.stubGlobal("fetch", fetchMock);

    render(<HistoryWorkspace />);

    await waitFor(() => {
      expect(screen.getByText("katalog.jpg")).toBeTruthy();
      expect(screen.getByText("promo.mp4")).toBeTruthy();
    });

    expect(screen.getAllByText(/15\.0 MB \/ 250 MB/).length).toBeGreaterThan(0);
    const expiryBadge = screen.getByText("Sisa 29 hari");
    expect(expiryBadge.parentElement?.className).toContain("inset-x-2");
    expect(expiryBadge.parentElement?.className).toContain("justify-between");
    const cekForensikBtn = screen.getByRole("button", { name: /Cek Forensik/i });
    expect(cekForensikBtn.parentElement?.className).toContain("grid-cols-1");

    // Filter to Video MP4
    fireEvent.click(screen.getByRole("tab", { name: "Video MP4 (1)" }));
    expect(screen.queryByText("katalog.jpg")).toBeNull();
    expect(screen.getByText("promo.mp4")).toBeTruthy();

    // Reset back to All & check Pakai Pengaturan href
    fireEvent.click(screen.getByRole("tab", { name: "Semua (2)" }));
    const reuseLinks = screen.getAllByRole("link", {
      name: /Pakai Pengaturan/i,
    });
    expect(reuseLinks[0]?.getAttribute("href")).toContain("/editor?config=");
    expect(reuseLinks[0]?.getAttribute("href")).toContain("preset=wm-preset-1");
    expect(reuseLinks[1]?.getAttribute("href")).toContain(
      "/editor/video?config=",
    );

    // Trigger re-download
    const redownloadButtons = screen.getAllByText("Unduh Ulang");
    fireEvent.click(redownloadButtons[0]!);
    await waitFor(() => {
      expect(
        fetchMock.mock.calls.some(([u]) =>
          String(u).includes("/api/results/res-1/download"),
        ),
      ).toBe(true);
    });

    // Open confirm delete modal & confirm
    const deleteButtons = screen.getAllByRole("button", { name: /^Hapus$/i });
    fireEvent.click(deleteButtons[0]!);
    expect(screen.getByText("Hapus File Riwayat Permanen?")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Hapus Permanen" }));

    await waitFor(() => {
      expect(screen.queryByText("katalog.jpg")).toBeNull();
    });
    expect(screen.getAllByText(/10\.0 MB \/ 250 MB/).length).toBeGreaterThan(0);
  });

  it("supports Load More pagination when total > initial 24 items (P1-9)", async () => {
    const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
      const url = typeof input === "string" ? input : input.toString();
      const parsedUrl = new URL(url, "http://localhost");
      const offset = Number(parsedUrl.searchParams.get("offset") ?? "0");
      return new Response(
        JSON.stringify({
          items: [
            {
              id: offset === 0 ? "res-page-1" : "res-page-2",
              watermark_id: null,
              media_type: "image",
              original_filename: offset === 0 ? "halaman-1.png" : "halaman-2.png",
              output_format: "png",
              file_size_bytes: 1024 * 1024,
              width: 800,
              height: 600,
              duration_seconds: null,
              config_snapshot: DEFAULT_WATERMARK_CONFIG,
              thumbnail_url: "",
              created_at: "2026-12-01T00:00:00Z",
              expires_at: "2026-12-31T00:00:00Z",
              days_remaining: 30,
            },
          ],
          total: 2,
          usage: {
            used_bytes: 2 * 1024 * 1024,
            storage_quota_bytes: USER_STORAGE_QUOTA_BYTES,
            preset_count: 0,
            max_presets: 20,
          },
        }),
        { status: 200 },
      );
    });
    vi.stubGlobal("fetch", fetchMock);

    render(<HistoryWorkspace />);
    expect(await screen.findByText("halaman-1.png")).toBeTruthy();
    const loadMoreBtn = screen.getByRole("button", {
      name: /Muat Lebih Banyak \(1 lagi\)/i,
    });
    fireEvent.click(loadMoreBtn);
    expect(await screen.findByText("halaman-2.png")).toBeTruthy();
  });
});
