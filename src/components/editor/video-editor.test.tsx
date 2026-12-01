import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { VideoEditorWorkspace } from "./VideoEditorWorkspace";

vi.mock("next/navigation", () => ({
  usePathname: () => "/editor/video",
}));

describe("VideoEditorWorkspace (T-013)", () => {
  it("renders DesignKit editor-video controls, progressbar, cancel, Download MP4, and Sakuga components", () => {
    const html = renderToStaticMarkup(<VideoEditorWorkspace />);

    expect(html).toContain("Editor Watermark Video");
    expect(html).toContain("/vendor/ffmpeg/");
    expect(html).toContain('role="progressbar"');
    expect(html).toContain("Batalkan Proses");
    expect(html).toContain("Download MP4");
    expect(html).toContain("Export Video MP4");
    expect(html).toContain('data-state="warning"');
    expect(html).toContain("<sakuga-slider");
    expect(html).toContain("<sakuga-button");
    expect(html).not.toContain("Mode Tamu");
    expect(html).not.toContain("\u2014");
  });
});
