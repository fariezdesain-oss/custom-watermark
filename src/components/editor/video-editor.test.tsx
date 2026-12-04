import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { VideoEditorWorkspace } from "./VideoEditorWorkspace";

vi.mock("next/navigation", () => ({
  usePathname: () => "/editor/video",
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
    expect(html).not.toContain("Mode Tamu");
    expect(html).not.toContain("\u2014");
    expect(html).toContain("lg:sticky lg:top-[84px]");
    expect(html).toContain("grid-cols-2 gap-2 pt-1 sm:grid-cols-4");
  });
});
