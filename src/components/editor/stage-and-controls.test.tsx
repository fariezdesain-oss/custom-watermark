import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { DEFAULT_WATERMARK_CONFIG } from "@/core/domain/watermark-config";
import { InteractiveWatermarkStage } from "./InteractiveWatermarkStage";
import { WatermarkControlsPanel } from "./WatermarkControlsPanel";

describe("InteractiveWatermarkStage & WatermarkControlsPanel (T-010)", () => {
  it("renders InteractiveWatermarkStage with empty state when no media is loaded", () => {
    const html = renderToStaticMarkup(
      <InteractiveWatermarkStage
        media={null}
        watermark={null}
        config={DEFAULT_WATERMARK_CONFIG}
        zoomPercent={100}
        onZoomChange={vi.fn()}
        onConfigInput={vi.fn()}
      />,
    );

    expect(html).toContain('data-state="empty"');
    expect(html).toContain("Belum ada media dipilih");
    expect(html).toContain("Reset Posisi");
  });

  it("renders drag + corner resize handles in Single mode and multi-tile preview in Tiling mode", () => {
    const singleHtml = renderToStaticMarkup(
      <InteractiveWatermarkStage
        media={{
          kind: "image",
          url: "blob:sample",
          width: 1920,
          height: 1080,
          filename: "ilustrasi-karakter.png",
        }}
        watermark={{
          url: "blob:wm",
          width: 400,
          height: 200,
          name: "Logo Studio",
        }}
        config={DEFAULT_WATERMARK_CONFIG}
        zoomPercent={100}
        onZoomChange={vi.fn()}
        onConfigInput={vi.fn()}
      />,
    );

    expect(singleHtml).toContain("ilustrasi-karakter.png");
    expect(singleHtml).toContain("Ubah ukuran watermark dari sudut kanan bawah");

    const tilingHtml = renderToStaticMarkup(
      <InteractiveWatermarkStage
        media={{
          kind: "image",
          url: "blob:sample",
          width: 1920,
          height: 1080,
          filename: "ilustrasi-karakter.png",
        }}
        watermark={{
          url: "blob:wm",
          width: 400,
          height: 200,
          name: "Logo Studio",
        }}
        config={{ ...DEFAULT_WATERMARK_CONFIG, mode: "tiling" }}
        zoomPercent={100}
        onZoomChange={vi.fn()}
        onConfigInput={vi.fn()}
      />,
    );

    expect(tilingHtml).toContain("Mode: Tiling");
    expect(tilingHtml).not.toContain("Ubah ukuran watermark");
  });

  it("uses <sakuga-slider> for scale, opacity, margin, rotation, and tileGap", () => {
    const html = renderToStaticMarkup(
      <WatermarkControlsPanel
        config={{ ...DEFAULT_WATERMARK_CONFIG, mode: "tiling" }}
        onConfigInput={vi.fn()}
        onConfigCommit={vi.fn()}
      />,
    );

    expect(html).toContain('name="scale"');
    expect(html).toContain('name="opacity"');
    expect(html).toContain('name="margin"');
    expect(html).toContain('name="rotation"');
    expect(html).toContain('name="tileGap"');
    expect(html).toContain("<sakuga-slider");
    expect(html).not.toContain('type="range"');
    expect(html).not.toContain("\u2014");
  });
});
