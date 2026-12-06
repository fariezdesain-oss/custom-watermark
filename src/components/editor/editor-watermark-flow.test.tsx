// @vitest-environment jsdom
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import * as ffmpegEngine from "@/core/media/ffmpeg-engine";
import { DEFAULT_WATERMARK_CONFIG } from "@/core/domain/watermark-config";
import * as presetClient from "@/lib/preset-client";
import * as rasterizer from "@/core/watermark/rasterizer";
import { ImageEditorWorkspace } from "./ImageEditorWorkspace";
import { VideoEditorWorkspace } from "./VideoEditorWorkspace";

const pushMock = vi.fn();

vi.mock("next/navigation", () => ({
  usePathname: () => "/editor",
  useRouter: () => ({
    push: pushMock,
    refresh: vi.fn(),
  }),
}));

describe("Image & Video Editor 3-in-1 Watermark Source integration (Task 7)", () => {
  beforeEach(() => {
    pushMock.mockReset();
    vi.stubGlobal(
      "fetch",
      vi.fn(async () =>
        new Response(
          JSON.stringify({
            items: [],
            usage: {
              used_bytes: 0,
              storage_quota_bytes: 262_144_000,
              preset_count: 0,
              max_presets: 20,
            },
          }),
          { status: 200, headers: { "content-type": "application/json" } },
        ),
      ),
    );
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
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it("applies Text Watermark modal output inside ImageEditorWorkspace", async () => {
    vi.spyOn(rasterizer, "rasterizeTextWatermark").mockResolvedValue({
      blob: new Blob(["png"], { type: "image/png" }),
      width: 640,
      height: 180,
      name: "Tulisan: Kira Studio",
    });

    render(<ImageEditorWorkspace />);

    const pickImgBtn = screen.getByRole("button", { name: /Pilih Gambar/i });
    expect(pickImgBtn.parentElement?.className).toContain("items-start");
    expect(pickImgBtn.parentElement?.className).not.toContain("items-stretch");

    const trigger = screen.getByRole("button", { name: /Sumber watermark/i });
    fireEvent.click(trigger);

    expect(
      screen.getByRole("menuitem", { name: /Upload Foto \/ Logo/i }),
    ).toBeTruthy();
    expect(screen.getByRole("menuitem", { name: /Buat Tulisan/i })).toBeTruthy();
    expect(
      screen.getByRole("menuitem", { name: /Buat Tanda Tangan/i }),
    ).toBeTruthy();

    fireEvent.click(screen.getByRole("menuitem", { name: /Buat Tulisan/i }));

    expect(
      screen.getByRole("dialog", { name: /Buat Watermark Tulisan/i }),
    ).toBeTruthy();

    const submitBtn = screen
      .getByText("Terapkan Tulisan")
      .closest("sakuga-button")!;
    fireEvent.click(submitBtn);

    await waitFor(() => {
      expect(
        screen.getByRole("button", { name: /Sumber watermark: Tulisan/i }),
      ).toBeTruthy();
      expect(
        screen.getByRole("button", { name: /Ubah Tulisan Aktif/i }),
      ).toBeTruthy();
    });
  });

  it("applies Signature Watermark modal output inside VideoEditorWorkspace", async () => {
    vi.spyOn(rasterizer, "rasterizeSignatureWatermark").mockResolvedValue({
      blob: new Blob(["png"], { type: "image/png" }),
      width: 800,
      height: 300,
      name: "Tanda Tangan: Studio",
    });

    render(<VideoEditorWorkspace />);

    const trigger = screen.getByRole("button", { name: /Sumber watermark/i });
    fireEvent.click(trigger);
    fireEvent.click(
      screen.getByRole("menuitem", { name: /Buat Tanda Tangan/i }),
    );

    expect(
      screen.getByRole("dialog", { name: /Buat Watermark Tanda Tangan/i }),
    ).toBeTruthy();

    fireEvent.click(screen.getByRole("button", { name: /Font Great Vibes/i }));
    fireEvent.change(
      screen.getByLabelText(/Nama atau Inisial Tanda Tangan/i),
      { target: { value: "Studio" } },
    );

    const submitBtn = screen
      .getByText("Terapkan Tanda Tangan")
      .closest("sakuga-button")!;
    fireEvent.click(submitBtn);

    await waitFor(() => {
      expect(
        screen.getByRole("button", { name: /Sumber watermark: Tanda Tangan/i }),
      ).toBeTruthy();
      expect(
        screen.getByRole("button", { name: /Ubah Tanda Tangan Aktif/i }),
      ).toBeTruthy();
    });
  });

  it("cancels shared FFmpeg engine on VideoEditor unmount, updates activePresetId after saving preset, and blocks empty preset preview_url", async () => {
    const cancelSpy = vi.fn();
    vi.spyOn(ffmpegEngine, "getSharedVideoEngine").mockReturnValue({
      cancel: cancelSpy,
      processVideoWatermark: vi.fn(),
    } as unknown as ffmpegEngine.FfmpegVideoEngine);

    const { unmount } = render(<VideoEditorWorkspace />);
    unmount();
    expect(cancelSpy).toHaveBeenCalledTimes(1);

    vi.spyOn(rasterizer, "rasterizeTextWatermark").mockResolvedValue({
      blob: new Blob(["png"], { type: "image/png" }),
      width: 640,
      height: 180,
      name: "Tulisan: Kira Studio",
    });
    vi.spyOn(presetClient, "fetchUserPresetsClient").mockResolvedValue({
      items: [
        {
          id: "11111111-1111-4111-8111-111111111111",
          name: "Broken Empty URL",
          mime_type: "image/png",
          file_size_bytes: 512,
          width: 100,
          height: 100,
          is_default: false,
          preview_url: "",
          created_at: new Date().toISOString(),
        },
      ],
      usage: {
        used_bytes: 512,
        storage_quota_bytes: 262_144_000,
        preset_count: 1,
        max_presets: 20,
      },
    });
    const uploadSpy = vi
      .spyOn(presetClient, "uploadWatermarkPresetClient")
      .mockResolvedValue({
        id: "22222222-2222-4222-8222-222222222222",
        name: "Tulisan: Kira Studio",
        mime_type: "image/png",
        file_size_bytes: 600,
        width: 640,
        height: 180,
        is_default: false,
        preview_url: "https://example.com/p.png",
        created_at: new Date().toISOString(),
      });

    const fetchSpy = vi.mocked(fetch);
    fetchSpy.mockClear();

    render(<ImageEditorWorkspace />);
    const choosePresetTrigger = await screen.findByRole("button", {
      name: /Pilih Preset/i,
    });
    expect(screen.queryByRole("menuitem", { name: /Broken Empty URL/i })).toBeNull();
    fireEvent.click(choosePresetTrigger);
    const brokenPresetBtn = await screen.findByRole("menuitem", {
      name: /Broken Empty URL/i,
    });
    fireEvent.click(brokenPresetBtn);
    await waitFor(() => {
      expect(screen.getByRole("alert").textContent).toMatch(/URL pratinjau preset tidak tersedia/i);
    });
    expect(fetchSpy).not.toHaveBeenCalledWith("");

    fireEvent.click(screen.getByRole("button", { name: /Sumber watermark/i }));
    fireEvent.click(screen.getByRole("menuitem", { name: /Buat Tulisan/i }));
    fireEvent.click(screen.getByText("Terapkan Tulisan").closest("sakuga-button")!);

    const savePresetBtn = await screen.findByRole("button", {
      name: /Simpan sebagai Preset/i,
    });
    fireEvent.click(savePresetBtn);
    await waitFor(() => {
      expect(uploadSpy).toHaveBeenCalledWith(
        expect.objectContaining({ setAsDefault: false }),
      );
      expect(
        screen.queryByRole("button", { name: /Simpan sebagai Preset/i }),
      ).toBeNull();
      const savedStatus = document.querySelector('[data-saved="true"]');
      expect(savedStatus).toBeTruthy();
      expect(savedStatus?.textContent).toContain("Tersimpan ke Preset Saya");
      expect(savedStatus?.querySelector(".sakuga-check-path")).toBeTruthy();
    });
  }, 15_000);

  it("normalizes empty preset fetch blob.type to preset.mime_type so export validation succeeds (P1-3)", async () => {
    vi.spyOn(presetClient, "fetchUserPresetsClient").mockResolvedValue({
      items: [
        {
          id: "33333333-3333-4333-8333-333333333333",
          name: "Preset Tanpa Header MIME",
          mime_type: "image/png",
          file_size_bytes: 512,
          width: 240,
          height: 120,
          is_default: true,
          preview_url: "https://storage.local/download/no-mime.png",
          created_at: new Date().toISOString(),
        },
      ],
      usage: {
        used_bytes: 512,
        storage_quota_bytes: 262_144_000,
        preset_count: 1,
        max_presets: 20,
      },
    });

    vi.stubGlobal(
      "fetch",
      vi.fn(async () => ({
        ok: true,
        blob: async () => new Blob(["png-bytes"], { type: "" }),
      })),
    );

    render(<ImageEditorWorkspace />);

    await waitFor(() => {
      expect(
        screen.getByText(/Preset "Preset Tanpa Header MIME" aktif pada kanvas/i),
      ).toBeTruthy();
    });
  });

  it("shows Pilih Preset selector without auto-applying non-default saved presets in ImageEditorWorkspace and VideoEditorWorkspace", async () => {
    vi.spyOn(presetClient, "fetchUserPresetsClient").mockResolvedValue({
      items: [
        {
          id: "44444444-4444-4444-8444-444444444444",
          name: "Logo Tersimpan",
          mime_type: "image/png",
          file_size_bytes: 512,
          width: 240,
          height: 120,
          is_default: false,
          preview_url: "/api/watermarks/44444444-4444-4444-8444-444444444444/file",
          created_at: new Date().toISOString(),
        },
      ],
      usage: {
        used_bytes: 512,
        storage_quota_bytes: 262_144_000,
        preset_count: 1,
        max_presets: 20,
      },
    });
    const fetchSpy = vi.fn();
    vi.stubGlobal("fetch", fetchSpy);

    const { unmount } = render(<ImageEditorWorkspace />);
    const imgPresetBtn = await screen.findByRole("button", {
      name: /Pilih Preset/i,
    });
    expect(imgPresetBtn).toBeTruthy();
    expect(imgPresetBtn.className).toContain("overflow-hidden");
    expect(imgPresetBtn.parentElement?.className).toContain("min-w-0");
    expect(fetchSpy).not.toHaveBeenCalled();
    unmount();

    render(<VideoEditorWorkspace />);
    const vidPresetBtn = await screen.findByRole("button", {
      name: /Pilih Preset/i,
    });
    expect(vidPresetBtn).toBeTruthy();
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it("resets watermark position to accountDefaultConfig center in both ImageEditorWorkspace and VideoEditorWorkspace", () => {
    const centerDefaults = {
      ...DEFAULT_WATERMARK_CONFIG,
      positionPreset: "center" as const,
      xRatio: 0.5,
      yRatio: 0.5,
      rotationDeg: 12,
    };

    const { unmount } = render(
      <ImageEditorWorkspace
        initialConfig={centerDefaults}
        accountDefaultConfig={centerDefaults}
      />,
    );
    fireEvent.click(screen.getByRole("button", { name: "Kiri Atas" }));
    expect(
      screen.getByRole("button", { name: "Kiri Atas" }).getAttribute("aria-pressed"),
    ).toBe("true");
    fireEvent.click(screen.getByRole("button", { name: "Reset Posisi" }));
    expect(
      screen.getByRole("button", { name: "Tengah" }).getAttribute("aria-pressed"),
    ).toBe("true");
    unmount();

    render(
      <VideoEditorWorkspace
        initialConfig={centerDefaults}
        accountDefaultConfig={centerDefaults}
      />,
    );
    fireEvent.click(screen.getByRole("button", { name: "Kanan Bawah" }));
    expect(
      screen.getByRole("button", { name: "Kanan Bawah" }).getAttribute("aria-pressed"),
    ).toBe("true");
    fireEvent.click(screen.getByRole("button", { name: "Reset Posisi" }));
    expect(
      screen.getByRole("button", { name: "Tengah" }).getAttribute("aria-pressed"),
    ).toBe("true");
  });

  it("renders Buka Editor Video / Kembali ke Editor Gambar and Default Akun as compact secondary SakugaButton navigating cleanly", () => {
    const { unmount } = render(<ImageEditorWorkspace />);

    const videoNavBtn = screen
      .getByText("Buka Editor Video")
      .closest("sakuga-button");
    const imgDefaultAccountBtn = screen
      .getByText("Default Akun")
      .closest("sakuga-button");

    expect(videoNavBtn).not.toBeNull();
    expect(videoNavBtn?.getAttribute("variant")).toBe("secondary");
    expect(videoNavBtn?.className).toContain("sakuga-btn-compact");

    expect(imgDefaultAccountBtn).not.toBeNull();
    expect(imgDefaultAccountBtn?.getAttribute("variant")).toBe("secondary");
    expect(imgDefaultAccountBtn?.className).toContain("sakuga-btn-compact");

    fireEvent.click(videoNavBtn!);
    expect(pushMock).toHaveBeenCalledWith("/editor/video");

    fireEvent.click(imgDefaultAccountBtn!);
    expect(pushMock).toHaveBeenCalledWith("/settings");

    unmount();
    pushMock.mockReset();

    render(<VideoEditorWorkspace />);

    const backToImageBtn = screen
      .getByText("Kembali ke Editor Gambar")
      .closest("sakuga-button");
    const vidDefaultAccountBtn = screen
      .getByText("Default Akun")
      .closest("sakuga-button");

    expect(backToImageBtn).not.toBeNull();
    expect(backToImageBtn?.getAttribute("variant")).toBe("secondary");
    expect(backToImageBtn?.className).toContain("sakuga-btn-compact");

    expect(vidDefaultAccountBtn).not.toBeNull();
    expect(vidDefaultAccountBtn?.getAttribute("variant")).toBe("secondary");
    expect(vidDefaultAccountBtn?.className).toContain("sakuga-btn-compact");

    fireEvent.click(backToImageBtn!);
    expect(pushMock).toHaveBeenCalledWith("/editor");

    fireEvent.click(vidDefaultAccountBtn!);
    expect(pushMock).toHaveBeenCalledWith("/settings");
  });
});

