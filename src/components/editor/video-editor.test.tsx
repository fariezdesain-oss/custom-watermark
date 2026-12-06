import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { VideoEditorWorkspace } from "./VideoEditorWorkspace";

vi.mock("next/navigation", () => ({
  usePathname: () => "/editor/video",
  useRouter: () => ({
    push: vi.fn(),
    refresh: vi.fn(),
  }),
}));

describe("VideoEditorWorkspace (T-013)", () => {
  it("renders DesignKit editor-video controls, sakuga-progress, cancel, Download MP4, and Sakuga components", () => {
    const html = renderToStaticMarkup(<VideoEditorWorkspace />);

    expect(html).toContain("Editor Watermark Video");
    expect(html).toContain("Pilih Video");
    expect(html).toContain("Pilih Watermark");
    expect(html).toContain('aria-haspopup="menu"');
    expect(html).toContain("/vendor/ffmpeg/");
    expect(html).toContain("<sakuga-progress");
    expect(html).toContain('label="Progres render video MP4"');
    expect(html).not.toContain('demo=""');
    expect(html).toContain("Batalkan Proses");
    expect(html).toContain("Download MP4");
    expect(html).toContain("Export Video MP4");
    expect(html).toContain('data-state="warning"');
    expect(html).toContain("<sakuga-slider");
    expect(html).toContain("<sakuga-button");
    expect(html).toContain("Kembali ke Editor Gambar");
    expect(html).toContain("Default Akun");
    expect(html).toContain("sakuga-btn-compact");
    expect(html).not.toContain("Simpan ke Akun");
    expect(html).not.toContain("Kuota:");
    expect(html).not.toContain("Riwayat");
    expect(html).not.toContain("/history");
    expect(html).not.toContain("Mode Tamu");
    expect(html).not.toContain("\u2014");
    expect(html).toContain("lg:sticky lg:top-[84px]");
    expect(html).toContain("grid-cols-1 gap-2 pt-1 min-[420px]:grid-cols-2");
  });
});
