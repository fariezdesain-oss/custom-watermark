// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { useState } from "react";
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
    expect(html).toContain("var(--stage-checker-bg)");
    expect(html).toContain("var(--stage-empty-bg)");
    expect(html).not.toContain("bg-[#262259]");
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
    expect(html).not.toContain("data-lenis-prevent");
    expect(html).not.toContain("\u2014");
  });

  it("keeps the same DOM node and focus across pointer drag, keyboard arrow nudge, and resets dragging on pointercancel", () => {
    function Harness() {
      const [cfg, setCfg] = useState(DEFAULT_WATERMARK_CONFIG);
      return (
        <InteractiveWatermarkStage
          media={{
            kind: "image",
            url: "blob:sample",
            width: 1000,
            height: 600,
            filename: "test.png",
          }}
          watermark={{
            url: "blob:wm",
            width: 200,
            height: 100,
            name: "Logo",
          }}
          config={cfg}
          zoomPercent={150}
          onZoomChange={vi.fn()}
          onConfigInput={setCfg}
          onConfigCommit={setCfg}
        />
      );
    }

    render(<Harness />);
    const wmNode = screen.getByRole("application", {
      name: /Watermark interaktif/i,
    });
    wmNode.focus();
    expect(document.activeElement).toBe(wmNode);

    fireEvent.keyDown(wmNode, { key: "ArrowRight" });
    expect(
      screen.getByRole("application", { name: /Watermark interaktif/i }),
    ).toBe(wmNode);
    expect(document.activeElement).toBe(wmNode);

    fireEvent.pointerDown(wmNode, {
      pointerId: 1,
      clientX: 100,
      clientY: 100,
    });
    expect(wmNode.className).toContain("cursor-grabbing");

    fireEvent.pointerMove(wmNode, {
      pointerId: 1,
      clientX: 180,
      clientY: 140,
    });
    expect(
      screen.getByRole("application", { name: /Watermark interaktif/i }),
    ).toBe(wmNode);

    fireEvent.pointerCancel(wmNode, { pointerId: 1 });
    expect(wmNode.className).not.toContain("cursor-grabbing");
    cleanup();
  });

  it("enables smart sticky follow by default and toggles between Ikuti Layar and Statis", () => {
    render(
      <InteractiveWatermarkStage
        media={null}
        watermark={null}
        config={DEFAULT_WATERMARK_CONFIG}
        zoomPercent={100}
        onZoomChange={vi.fn()}
        onConfigInput={vi.fn()}
      />,
    );

    const section = screen.getByLabelText("Kanvas pratinjau interaktif");
    expect(section.getAttribute("data-sticky-follow")).toBe("on");
    expect(section.className).toContain("max-lg:sticky");

    const toggleBtn = screen.getByRole("button", {
      name: /Lepas kanvas dari layar saat scroll/i,
    });
    expect(toggleBtn.getAttribute("aria-pressed")).toBe("true");
    fireEvent.click(toggleBtn);

    expect(section.getAttribute("data-sticky-follow")).toBe("off");
    expect(section.className).not.toContain("max-lg:sticky");
    expect(
      screen.getByRole("button", {
        name: /Sematkan kanvas agar mengikuti layar saat scroll/i,
      }).getAttribute("aria-pressed"),
    ).toBe("false");
    cleanup();
  });

  it("truncates long unbroken media filenames inside min-w-0 bounds so stage never overlaps preset sidebar", () => {
    const longName =
      "KESEHATAN_MENTAL_ALA_ISLAM_-_PUTBAL_[BJhnAMR7YfA]_9x16_1080p_9b5bdcdc.mp4";
    render(
      <InteractiveWatermarkStage
        media={{
          kind: "video",
          url: "blob:long-video",
          width: 1080,
          height: 1920,
          filename: longName,
          sizeLabel: "20.8 MB",
        }}
        watermark={null}
        config={DEFAULT_WATERMARK_CONFIG}
        zoomPercent={100}
        onZoomChange={vi.fn()}
        onConfigInput={vi.fn()}
      />,
    );

    const section = screen.getByLabelText("Kanvas pratinjau interaktif");
    expect(section.className).toContain("min-w-0");
    expect(section.className).toContain("max-w-full");

    const labelSpan = screen.getByText(/KESEHATAN_MENTAL_ALA_ISLAM/);
    expect(labelSpan.className).toContain("min-w-0");
    expect(labelSpan.className).toContain("flex-1");
    expect(labelSpan.className).toContain("truncate");
    expect(labelSpan.getAttribute("title")).toBe(
      `${longName} · 1080 x 1920 px · 20.8 MB`,
    );
    expect(screen.queryByRole("button", { name: /Putar atau jeda/i })).toBeNull();
    expect(screen.queryByText("Putar/Jeda")).toBeNull();

    const checkerStage = labelSpan
      .closest("section")
      ?.querySelector('[style*="--stage-checker-bg"]');
    expect(checkerStage?.className).toContain("overflow-hidden");
    expect(checkerStage?.className).toContain(
      "lg:[--stage-preview-h:clamp(420px,calc(100dvh-212px),640px)]",
    );
    cleanup();
  });
});
