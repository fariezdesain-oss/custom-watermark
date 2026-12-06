import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { ImageEditorWorkspace } from "./ImageEditorWorkspace";

vi.mock("next/navigation", () => ({
  usePathname: () => "/editor",
  useRouter: () => ({
    push: vi.fn(),
    refresh: vi.fn(),
  }),
}));

describe("ImageEditorWorkspace (T-011)", () => {
  it("renders canvas stage, upload controls, Sakuga Slider & Button, format select, and 4 states", () => {
    const html = renderToStaticMarkup(<ImageEditorWorkspace />);

    expect(html).toContain("Editor Watermark Gambar");
    expect(html).toContain("Pilih Gambar");
    expect(html).toContain("Pilih Watermark");
    expect(html).toContain('aria-haspopup="menu"');
    expect(html).toContain("<sakuga-slider");
    expect(html).toContain("<sakuga-button");
    expect(html).toContain("Buka Editor Video");
    expect(html).toContain("Default Akun");
    expect(html).toContain("sakuga-btn-compact");
    expect(html).toContain("Export &amp; Download Gambar");
    expect(html).toContain('value="png"');
    expect(html).toContain('value="jpg"');
    expect(html).toContain('value="webp"');
    expect(html).toContain('data-state="empty"');
    expect(html).not.toContain("Simpan ke Akun");
    expect(html).not.toContain("Kuota:");
    expect(html).not.toContain("Riwayat");
    expect(html).not.toContain("/history");
    expect(html).not.toContain("Mode Tamu");
    expect(html).not.toContain("\u2014");
  });
});
