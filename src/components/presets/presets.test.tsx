// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, describe, expect, it, vi } from "vitest";
import * as presetClient from "@/lib/preset-client";
import { PresetsWorkspace } from "./PresetsWorkspace";

vi.mock("next/navigation", () => ({
  usePathname: () => "/presets",
}));

describe("PresetsWorkspace (T-016)", () => {
  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
  });

  it("renders preset header with single topbar counter badge and without duplicate header actions", () => {
    const html = renderToStaticMarkup(<PresetsWorkspace />);

    expect(html).toContain("Preset Watermark Saya");
    expect(html.match(/0 \/ 20 Preset Terpakai/g)?.length).toBe(1);
    expect(html).not.toContain("+ Unggah Preset Baru");
    expect(html).not.toContain("Mode Tamu");
    expect(html).not.toContain("\u2014");
  });

  it("renders empty state CTA after loading completes with zero presets", async () => {
    vi.spyOn(presetClient, "fetchUserPresetsClient").mockResolvedValue({
      items: [],
      usage: {
        used_bytes: 0,
        storage_quota_bytes: 262_144_000,
        preset_count: 0,
        max_presets: 20,
      },
    });

    render(<PresetsWorkspace />);

    await waitFor(() => {
      expect(screen.getByText(/Belum ada preset watermark/i)).toBeTruthy();
      expect(screen.getByText("+ Unggah Preset Baru")).toBeTruthy();
      expect(screen.getByText("+ Tambah Preset")).toBeTruthy();
    });
  });

  it("keeps + Tambah Preset button visible when user already has >= 1 preset (P0-2)", async () => {
    vi.spyOn(presetClient, "fetchUserPresetsClient").mockResolvedValue({
      items: [
        {
          id: "preset-1",
          name: "Logo Utama",
          mime_type: "image/png",
          file_size_bytes: 4096,
          width: 300,
          height: 120,
          is_default: true,
          preview_url: "https://storage.local/download/logo.png",
          created_at: new Date().toISOString(),
        },
      ],
      usage: {
        used_bytes: 4096,
        storage_quota_bytes: 262_144_000,
        preset_count: 1,
        max_presets: 20,
      },
    });

    render(<PresetsWorkspace />);

    await waitFor(() => {
      expect(screen.getByText("Logo Utama")).toBeTruthy();
      const addButton = screen.getByText("+ Tambah Preset").closest("sakuga-button");
      expect(addButton).not.toBeNull();
      expect(addButton?.hasAttribute("disabled")).toBe(false);
      const useInEditor = document.querySelector(
        'a[href="/editor?preset=preset-1"]',
      );
      expect(useInEditor?.textContent?.trim()).toBe("Editor Gambar");
      expect(useInEditor?.parentElement?.className).toContain("grid-cols-2");
      const cardVideoLink = useInEditor?.parentElement?.querySelector(
        'a[href="/editor/video?preset=preset-1"]',
      );
      expect(cardVideoLink?.textContent?.trim()).toBe("Editor Video");

      fireEvent.click(addButton!);
      const submitBtn = screen.getByText("Simpan Preset").closest("sakuga-button");
      expect(submitBtn?.className).toContain("sakuga-btn-mini");
    });
  });
});
