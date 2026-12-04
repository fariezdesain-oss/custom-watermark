// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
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
    const offToggleBtn = screen.getByRole("button", {
      name: /Sematkan kanvas agar mengikuti layar saat scroll/i,
    });
    expect(offToggleBtn.getAttribute("aria-pressed")).toBe("false");
    expect(offToggleBtn.className).toContain("min-h-11");
    expect(offToggleBtn.className).toContain("px-1.5");
    expect(offToggleBtn.className).toContain("min-[360px]:px-2");

    const resetBtn = screen.getByRole("button", { name: "Reset Posisi" });
    expect(resetBtn.className).toContain("min-h-11");
    expect(resetBtn.className).toContain("px-1.5");
    expect(resetBtn.className).toContain("min-[360px]:px-2");

    const toolbarCard = offToggleBtn.closest("div.rounded-2xl");
    expect(toolbarCard?.className).toContain("px-2");
    expect(toolbarCard?.className).toContain("min-[360px]:px-3");
    expect(toolbarCard?.className).toContain("sm:px-4");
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

  it("renders Anti-AI protection controls, video motion selector, and forensic owner ID input", () => {
    const onCommit = vi.fn();
    render(
      <WatermarkControlsPanel
        config={{
          ...DEFAULT_WATERMARK_CONFIG,
          protectionLevel: "anti-ai",
          videoMotionMode: "floating",
          forensicEnabled: true,
          forensicOwnerTag: "STUDIO-01",
        }}
        showVideoMotion
        defaultOwnerTag="DEFAULT-TAG"
        onConfigInput={vi.fn()}
        onConfigCommit={onCommit}
      />,
    );

    expect(screen.getByText("4. Proteksi Anti-AI & Forensik")).toBeTruthy();
    const zeroRotBtn = screen.getByRole("button", { name: "0 deg" });
    expect(zeroRotBtn.parentElement?.className).toContain("grid-cols-3");
    const maxBtn = screen.getByRole("button", { name: "Proteksi Maksimal" });
    expect(maxBtn).toBeTruthy();
    fireEvent.click(maxBtn);
    expect(onCommit).toHaveBeenCalledWith(
      expect.objectContaining({
        protectionLevel: "max",
        forensicEnabled: true,
        forensicResizeResistant: true,
      }),
    );

    const stdBtn = screen.getByRole("button", { name: "Standar" });
    fireEvent.click(stdBtn);
    expect(onCommit).toHaveBeenCalledWith(
      expect.objectContaining({
        protectionLevel: "standard",
        forensicEnabled: false,
        forensicResizeResistant: false,
      }),
    );

    const zoneHopBtn = screen.getByRole("button", { name: "Pindah Zona" });
    fireEvent.click(zoneHopBtn);
    expect(onCommit).toHaveBeenCalledWith(
      expect.objectContaining({ videoMotionMode: "zone-hop" }),
    );

    const resizeToggle = document.querySelector(
      'sakuga-toggle[name="forensicResizeResistant"]',
    );
    expect(resizeToggle?.getAttribute("label")).toMatch(/DCT Tahan Resize/i);
    expect(screen.getByText("Sidik Jari Forensik DCT")).toBeTruthy();
    expect(screen.getByText("DCT Tahan Resize (Grid Kanonik 256)")).toBeTruthy();
    expect(
      resizeToggle?.closest(".sakuga-toggle-compact-box"),
    ).toBeTruthy();
    expect(screen.getByLabelText(/ID Pemilik Forensik/i)).toBeTruthy();
    expect(document.body.innerHTML).not.toContain("\u2014");
    cleanup();
  });

  it("displays protection badges and micro-grid SVG overlay in Maksimal mode", () => {
    const html = renderToStaticMarkup(
      <InteractiveWatermarkStage
        media={{
          kind: "video",
          url: "blob:vid",
          width: 1280,
          height: 720,
          filename: "sample.mp4",
        }}
        watermark={{
          url: "blob:wm",
          width: 240,
          height: 120,
          name: "Logo",
        }}
        config={{
          ...DEFAULT_WATERMARK_CONFIG,
          protectionLevel: "max",
          videoMotionMode: "zone-hop",
        }}
        zoomPercent={100}
        onZoomChange={vi.fn()}
        onConfigInput={vi.fn()}
      />,
    );

    expect(html).toContain("Maksimal");
    expect(html).toContain("Pindah Zona");
    expect(html).toContain('data-anti-ai-grid="true"');
    expect(html).toContain("hard-light");
  });

  it("keeps empty-state title readable above full-width CTA button during mobile sticky compact", () => {
    const origIO = globalThis.IntersectionObserver;
    const origMatchMedia = window.matchMedia;
    let triggerEntry: ((entry: { isIntersecting: boolean; boundingClientRect: { top: number } }) => void) | null = null;

    globalThis.IntersectionObserver = class {
      constructor(cb: (entries: Array<{ isIntersecting: boolean; boundingClientRect: { top: number } }>) => void) {
        triggerEntry = (entry) => cb([entry]);
      }
      observe() {}
      disconnect() {}
    } as unknown as typeof IntersectionObserver;

    window.matchMedia = vi.fn().mockImplementation(() => ({
      matches: false,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    }));

    try {
      render(
        <InteractiveWatermarkStage
          media={null}
          watermark={null}
          config={DEFAULT_WATERMARK_CONFIG}
          zoomPercent={100}
          onZoomChange={vi.fn()}
          onConfigInput={vi.fn()}
          emptyTitle="Belum ada video dipilih"
          onPickMediaClick={vi.fn()}
        />,
      );

      act(() => {
        triggerEntry?.({ isIntersecting: false, boundingClientRect: { top: 20 } });
      });

      const emptyHeading = screen.getByRole("heading", {
        name: "Belum ada video dipilih",
      });
      const ctaButton = screen.getByRole("button", {
        name: "Pilih Media dari Perangkat",
      });
      expect(ctaButton.className).toContain("max-lg:w-full");
      expect(ctaButton.className).toContain("justify-center");
      expect(emptyHeading.parentElement?.className).toContain("min-w-0");
      expect(emptyHeading.parentElement?.className).toContain("flex-1");
    } finally {
      globalThis.IntersectionObserver = origIO;
      window.matchMedia = origMatchMedia;
      cleanup();
    }
  });

  it("resets watermark position and rotation to defaultPositionConfig instead of hardcoded bottom-right", () => {
    const onInput = vi.fn();
    const onCommit = vi.fn();

    render(
      <InteractiveWatermarkStage
        media={null}
        watermark={null}
        config={{
          ...DEFAULT_WATERMARK_CONFIG,
          positionPreset: "top-left",
          xRatio: 0.15,
          yRatio: 0.15,
          rotationDeg: 35,
          opacity: 60,
        }}
        defaultPositionConfig={{
          positionPreset: "center",
          xRatio: 0.5,
          yRatio: 0.5,
          rotationDeg: 15,
        }}
        zoomPercent={100}
        onZoomChange={vi.fn()}
        onConfigInput={onInput}
        onConfigCommit={onCommit}
      />,
    );

    fireEvent.click(screen.getByRole("button", { name: "Reset Posisi" }));

    expect(onInput).toHaveBeenCalledWith(
      expect.objectContaining({
        positionPreset: "center",
        xRatio: 0.5,
        yRatio: 0.5,
        rotationDeg: 15,
        opacity: 60,
      }),
    );
    expect(onCommit).toHaveBeenCalledWith(
      expect.objectContaining({
        positionPreset: "center",
        xRatio: 0.5,
        yRatio: 0.5,
        rotationDeg: 15,
      }),
    );
    cleanup();
  });
});
