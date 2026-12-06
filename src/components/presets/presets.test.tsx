// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import * as rasterizer from "@/core/watermark/rasterizer";
import * as mediaDimensions from "@/lib/media-dimensions";
import * as presetClient from "@/lib/preset-client";
import { PresetsWorkspace } from "./PresetsWorkspace";

vi.mock("next/navigation", () => ({
  usePathname: () => "/presets",
}));

describe("PresetsWorkspace (T-016)", () => {
  beforeEach(() => {
    if (!URL.createObjectURL) {
      URL.createObjectURL = vi.fn(() => "blob:mock-url");
    } else {
      vi.spyOn(URL, "createObjectURL").mockReturnValue("blob:mock-url");
    }
    if (!URL.revokeObjectURL) {
      URL.revokeObjectURL = vi.fn();
    } else {
      vi.spyOn(URL, "revokeObjectURL").mockImplementation(() => undefined);
    }
  });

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
      expect(
        document.querySelector('[style*="--stage-checker-bg"]'),
      ).not.toBeNull();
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

  it("calls <sakuga-toast>.show() when Simpan Preset succeeds with Upload Foto / Logo", async () => {
    const createdPreset = {
      id: "preset-2",
      name: "Logo Studio",
      mime_type: "image/png",
      file_size_bytes: 2048,
      width: 240,
      height: 100,
      is_default: false,
      preview_url: "https://storage.local/download/logo-2.png",
      created_at: new Date().toISOString(),
    };

    vi.spyOn(mediaDimensions, "readImageBlobDimensions").mockResolvedValue({
      width: 240,
      height: 100,
    });
    vi.spyOn(presetClient, "fetchUserPresetsClient")
      .mockResolvedValueOnce({
        items: [],
        usage: {
          used_bytes: 0,
          storage_quota_bytes: 262_144_000,
          preset_count: 0,
          max_presets: 20,
        },
      })
      .mockResolvedValueOnce({
        items: [createdPreset],
        usage: {
          used_bytes: 2048,
          storage_quota_bytes: 262_144_000,
          preset_count: 1,
          max_presets: 20,
        },
      });
    const uploadSpy = vi
      .spyOn(presetClient, "uploadWatermarkPresetClient")
      .mockResolvedValue(createdPreset);

    render(<PresetsWorkspace />);

    await waitFor(() => {
      expect(screen.getByText("+ Tambah Preset")).toBeTruthy();
    });

    const toastEl = document.querySelector("sakuga-toast") as
      | (HTMLElement & { show?: (text?: string) => void; hide?: () => void })
      | null;
    expect(toastEl).not.toBeNull();
    const showSpy = vi.fn();
    toastEl!.show = showSpy;

    fireEvent.click(screen.getByText("+ Tambah Preset"));

    const sourceBtn = screen.getByRole("button", { name: /Sumber watermark/i });
    fireEvent.click(sourceBtn);
    expect(
      screen.getByRole("menuitem", { name: /Upload Foto \/ Logo/i }),
    ).toBeTruthy();
    expect(screen.getByRole("menuitem", { name: /Buat Tulisan/i })).toBeTruthy();
    expect(
      screen.getByRole("menuitem", { name: /Buat Tanda Tangan/i }),
    ).toBeTruthy();

    const fileInput = screen.getByLabelText(
      /Pilih file logo preset/i,
    ) as HTMLInputElement;
    const pngFile = new File([new Uint8Array([137, 80, 78, 71])], "logo.png", {
      type: "image/png",
    });
    fireEvent.change(fileInput, { target: { files: [pngFile] } });

    await waitFor(() => {
      const nameInput = screen.getByLabelText("Nama Preset") as HTMLInputElement;
      expect(nameInput.value).toBe("logo");
    });

    const nameInput = screen.getByLabelText("Nama Preset") as HTMLInputElement;
    fireEvent.change(nameInput, { target: { value: "Logo Studio" } });

    const form = nameInput.closest("form")!;
    fireEvent.submit(form);

    await waitFor(() => {
      expect(uploadSpy).toHaveBeenCalledWith(
        expect.objectContaining({
          name: "Logo Studio",
          setAsDefault: false,
        }),
      );
      expect(showSpy).toHaveBeenCalledWith("Preset tersimpan");
    });
  });

  it("supports creating a preset using Buat Tulisan and Buat Tanda Tangan inside Tambah Preset", async () => {
    const createdTextPreset = {
      id: "preset-3",
      name: "Kira Studio",
      mime_type: "image/png",
      file_size_bytes: 3200,
      width: 640,
      height: 180,
      is_default: true,
      preview_url: "https://storage.local/download/tulisan.png",
      created_at: new Date().toISOString(),
    };

    vi.spyOn(rasterizer, "rasterizeTextWatermark").mockResolvedValue({
      blob: new Blob(["png"], { type: "image/png" }),
      width: 640,
      height: 180,
      name: "Tulisan: Kira Studio",
    });
    vi.spyOn(presetClient, "fetchUserPresetsClient")
      .mockResolvedValueOnce({
        items: [],
        usage: {
          used_bytes: 0,
          storage_quota_bytes: 262_144_000,
          preset_count: 0,
          max_presets: 20,
        },
      })
      .mockResolvedValueOnce({
        items: [createdTextPreset],
        usage: {
          used_bytes: 3200,
          storage_quota_bytes: 262_144_000,
          preset_count: 1,
          max_presets: 20,
        },
      });
    const uploadSpy = vi
      .spyOn(presetClient, "uploadWatermarkPresetClient")
      .mockResolvedValue(createdTextPreset);

    render(<PresetsWorkspace />);

    await waitFor(() => {
      expect(screen.getByText("+ Tambah Preset")).toBeTruthy();
    });

    fireEvent.click(screen.getByText("+ Tambah Preset"));
    fireEvent.click(screen.getByRole("button", { name: /Sumber watermark/i }));
    fireEvent.click(screen.getByRole("menuitem", { name: /Buat Tulisan/i }));

    expect(
      screen.getByRole("dialog", { name: /Buat Watermark Tulisan/i }),
    ).toBeTruthy();

    fireEvent.click(
      screen.getByText("Terapkan Tulisan").closest("sakuga-button")!,
    );

    await waitFor(() => {
      expect(screen.getByText("640 x 180 px")).toBeTruthy();
      const nameInput = screen.getByLabelText("Nama Preset") as HTMLInputElement;
      expect(nameInput.value).toBe("Kira Studio");
    });

    const checkbox = screen.getByRole("checkbox");
    fireEvent.click(checkbox);

    fireEvent.submit(
      (screen.getByLabelText("Nama Preset") as HTMLInputElement).closest("form")!,
    );

    await waitFor(() => {
      expect(uploadSpy).toHaveBeenCalledWith(
        expect.objectContaining({
          name: "Kira Studio",
          setAsDefault: true,
        }),
      );
    });
  });
});
