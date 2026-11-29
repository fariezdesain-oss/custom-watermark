// @vitest-environment jsdom
import React, { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ThemeProvider } from "@/components/ui/ThemeProvider";
import { MAX_IMAGE_SOURCE_BYTES } from "@/shared/constants";
import { ImageEditorClient } from "./ImageEditorClient";

(globalThis as Record<string, unknown>).IS_REACT_ACT_ENVIRONMENT = true;

vi.mock("next/navigation", () => ({
  useRouter: () => ({
    push: vi.fn(),
    refresh: vi.fn(),
  }),
}));

describe("ImageEditorClient integration (T-013)", () => {
  let container: HTMLDivElement;
  let root: Root;

  beforeEach(() => {
    container = document.createElement("div");
    document.body.appendChild(container);
    root = createRoot(container);
  });

  afterEach(() => {
    act(() => {
      root.unmount();
    });
    container.remove();
    vi.restoreAllMocks();
  });

  it("preserves slider config values when switching between Mode Single and Mode Tiling", () => {
    act(() => {
      root.render(
        <ThemeProvider>
          <ImageEditorClient isAuthenticated={false} initialGuestMode={true} />
        </ThemeProvider>
      );
    });

    const scaleSlider = container.querySelector<HTMLInputElement>("#wm-ukuran")!;
    const opacitySlider = container.querySelector<HTMLInputElement>("#wm-opacity")!;
    const setter = Object.getOwnPropertyDescriptor(
      window.HTMLInputElement.prototype,
      "value"
    )?.set;

    act(() => {
      setter?.call(scaleSlider, "42");
      scaleSlider.dispatchEvent(new Event("change", { bubbles: true }));
      setter?.call(opacitySlider, "60");
      opacitySlider.dispatchEvent(new Event("change", { bubbles: true }));
    });

    const tilingRadio = container.querySelector<HTMLInputElement>(
      'input[name="wm-mode"][value="tiling"]'
    )!;
    act(() => {
      tilingRadio.click();
    });

    expect(container.querySelector<HTMLInputElement>("#wm-ukuran")?.value).toBe("42");
    expect(container.querySelector<HTMLInputElement>("#wm-opacity")?.value).toBe("60");
    expect(container.querySelector<HTMLInputElement>("#jarak-tiling")).not.toBeNull();

    const singleRadio = container.querySelector<HTMLInputElement>(
      'input[name="wm-mode"][value="single"]'
    )!;
    act(() => {
      singleRadio.click();
    });

    expect(container.querySelector<HTMLInputElement>("#wm-ukuran")?.value).toBe("42");
    expect(container.querySelector<HTMLInputElement>("#wm-opacity")?.value).toBe("60");
  });

  it("opens GuestUpgradeModal on Simpan ke Akun for guests and validates >100MB upload", () => {
    act(() => {
      root.render(
        <ThemeProvider>
          <ImageEditorClient isAuthenticated={false} initialGuestMode={true} />
        </ThemeProvider>
      );
    });

    const saveResultBtn = Array.from(container.querySelectorAll("button")).find((b) =>
      b.textContent?.includes("Simpan ke Akun")
    )!;

    act(() => {
      saveResultBtn.click();
    });

    const modal = container.querySelector('[role="dialog"]');
    expect(modal).not.toBeNull();
    expect(modal?.textContent).toContain("Simpan Hasil ke Riwayat 30 Hari");

    // Close modal via Esc
    act(() => {
      document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
    });
    expect(container.querySelector('[role="dialog"]')).toBeNull();

    // Oversized image > 100 MB triggers Indonesian error state without calling server
    const input = container.querySelector<HTMLInputElement>("#upload-media-gambar")!;
    const bigFile = new File(["x"], "terlalu-besar.png", { type: "image/png" });
    Object.defineProperty(bigFile, "size", { value: MAX_IMAGE_SOURCE_BYTES + 10 });

    act(() => {
      Object.defineProperty(input, "files", { value: [bigFile], configurable: true });
      input.dispatchEvent(new Event("change", { bubbles: true }));
    });

    const errBox = container.querySelector('[data-state="error"]');
    expect(errBox?.textContent).toContain("100 MB");
  });

  it("nudges watermark position to custom via keyboard arrows on preview box", () => {
    act(() => {
      root.render(
        <ThemeProvider>
          <ImageEditorClient isAuthenticated={true} />
        </ThemeProvider>
      );
    });

    const wmBox = container.querySelector<HTMLDivElement>(".cw-wm-box")!;
    act(() => {
      wmBox.dispatchEvent(
        new KeyboardEvent("keydown", { key: "ArrowLeft", shiftKey: true, bubbles: true })
      );
    });

    const customBtn = Array.from(container.querySelectorAll("button")).find((b) =>
      b.textContent?.trim() === "Kustom"
    );
    expect(customBtn?.getAttribute("aria-pressed")).toBe("true");
  });
});

