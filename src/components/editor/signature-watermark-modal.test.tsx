// @vitest-environment jsdom
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { DEFAULT_SIGNATURE_WATERMARK_SPEC } from "@/core/domain/watermark-asset";
import * as rasterizer from "@/core/watermark/rasterizer";
import { SignatureWatermarkModal } from "./SignatureWatermarkModal";

describe("SignatureWatermarkModal (Task 6)", () => {
  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
  });

  it("validates empty signature, supports canvas drawing + Undo + style/gradient selection, and rasterizes on submit", async () => {
    const spyRasterize = vi
      .spyOn(rasterizer, "rasterizeSignatureWatermark")
      .mockResolvedValue({
        blob: new Blob(["png"], { type: "image/png" }),
        width: 1024,
        height: 440,
        name: "Tanda Tangan (Kaligrafi Pena)",
      });

    const onApply = vi.fn();
    const onClose = vi.fn();

    render(
      <SignatureWatermarkModal
        open
        initialSpec={DEFAULT_SIGNATURE_WATERMARK_SPEC}
        onClose={onClose}
        onApply={onApply}
      />,
    );

    const cancelBtn = screen.getByText("Batal").closest("sakuga-button");
    expect(cancelBtn).not.toBeNull();
    expect(cancelBtn?.getAttribute("variant")).toBe("secondary");
    expect(cancelBtn?.parentElement?.className).toContain("grid-cols-[auto_minmax(0,1fr)]");
    expect(cancelBtn?.parentElement?.className).toContain("sakuga-modal-actions");

    const submitBtn = screen
      .getByText("Terapkan Tanda Tangan")
      .closest("sakuga-button")!;
    fireEvent.click(submitBtn);
    const alertBanner = await screen.findByRole("alert");
    expect(alertBanner.textContent).toContain(
      "Buat goresan tanda tangan pada kanvas terlebih dahulu.",
    );
    expect(alertBanner.textContent).not.toContain("[");
    expect(alertBanner.textContent).not.toContain('"code"');
    expect(spyRasterize).not.toHaveBeenCalled();

    const pad = screen.getByLabelText(/Area kanvas tanda tangan/i);
    expect(pad.className).toContain("touch-none");

    Object.defineProperty(pad, "getBoundingClientRect", {
      value: () => ({
        left: 0,
        top: 0,
        width: 520,
        height: 220,
        right: 520,
        bottom: 220,
      }),
    });

    // Cancelled palm/gesture touch must not be committed as a signature stroke
    fireEvent.pointerDown(pad, { clientX: 50, clientY: 50, pointerId: 9, isPrimary: true });
    fireEvent.pointerMove(pad, { clientX: 90, clientY: 90, pointerId: 9 });
    fireEvent.pointerCancel(pad, { clientX: 90, clientY: 90, pointerId: 9 });

    // Stroke 1 with secondary pointer interruption ignored
    fireEvent.pointerDown(pad, { clientX: 40, clientY: 110, pointerId: 1, isPrimary: true });
    fireEvent.pointerDown(pad, { clientX: 300, clientY: 20, pointerId: 2, isPrimary: false });
    fireEvent.pointerMove(pad, { clientX: 300, clientY: 20, pointerId: 2 });
    fireEvent.pointerMove(pad, { clientX: 160, clientY: 60, pointerId: 1 });
    fireEvent.pointerUp(pad, { clientX: 300, clientY: 20, pointerId: 2 });
    fireEvent.pointerUp(pad, { clientX: 220, clientY: 120, pointerId: 1 });

    // Stroke 2
    fireEvent.pointerDown(pad, { clientX: 240, clientY: 120, pointerId: 1 });
    fireEvent.pointerUp(pad, { clientX: 300, clientY: 90, pointerId: 1 });

    // Undo removes Stroke 2, leaving Stroke 1
    fireEvent.click(screen.getByRole("button", { name: /^Undo$/i }));

    // Choose Calligraphy style + Gradient fill
    fireEvent.click(screen.getByRole("button", { name: /Kaligrafi Pena/i }));
    fireEvent.click(screen.getByRole("radio", { name: /Gradasi/i }));

    fireEvent.click(submitBtn);

    await waitFor(() => {
      expect(spyRasterize).toHaveBeenCalledWith(
        expect.objectContaining({
          styleId: "calligraphy",
          strokes: expect.arrayContaining([
            expect.objectContaining({
              points: expect.arrayContaining([
                expect.objectContaining({ x: 40, y: 110 }),
              ]),
            }),
          ]),
          fill: expect.objectContaining({ kind: "gradient" }),
        }),
      );
      const passedSpec = spyRasterize.mock.calls[0]?.[0];
      expect(passedSpec?.strokes).toHaveLength(1);
      expect(onApply).toHaveBeenCalledTimes(1);
      expect(onClose).toHaveBeenCalledTimes(1);
    });
  });

  it("supports typed signature font style when a font option is chosen", async () => {
    const spyRasterize = vi
      .spyOn(rasterizer, "rasterizeSignatureWatermark")
      .mockResolvedValue({
        blob: new Blob(["png"], { type: "image/png" }),
        width: 900,
        height: 320,
        name: "Tanda Tangan: N. Hoshino",
      });

    const onApply = vi.fn();
    const onClose = vi.fn();

    render(
      <SignatureWatermarkModal
        open
        initialSpec={DEFAULT_SIGNATURE_WATERMARK_SPEC}
        onClose={onClose}
        onApply={onApply}
      />,
    );

    const fontGroup = screen.getByRole("group", {
      name: /Pilihan gaya font tanda tangan/i,
    });
    expect(fontGroup.querySelectorAll("button").length).toBe(6);

    fireEvent.click(
      screen.getByRole("button", { name: /Tampilkan Semua \(30\)/i }),
    );
    expect(fontGroup.querySelectorAll("button").length).toBe(30);
    expect(fontGroup.textContent).not.toMatch(/Font Great Vibes|Font Pacifico/i);

    fireEvent.click(screen.getByRole("button", { name: /Font Pacifico/i }));
    fireEvent.click(screen.getByRole("button", { name: /Latar Terang/i }));
    const nameInput = screen.getByLabelText(/Nama atau Inisial Tanda Tangan/i);
    fireEvent.change(nameInput, { target: { value: "N. Hoshino" } });
    expect(fontGroup.textContent).toContain("N. Hoshino");

    const cancelBtn = screen.getByText("Batal").closest("sakuga-button");
    expect(cancelBtn).not.toBeNull();
    expect(cancelBtn?.getAttribute("variant")).toBe("secondary");
    expect(cancelBtn?.parentElement?.className).toContain("grid-cols-[auto_minmax(0,1fr)]");
    expect(cancelBtn?.parentElement?.className).toContain("sakuga-modal-actions");
    expect(cancelBtn?.className).toContain("sakuga-btn-mini");

    const submitBtn = screen
      .getByText("Terapkan Tanda Tangan")
      .closest("sakuga-button")!;
    expect(submitBtn.className).toContain("sakuga-btn-mini");
    fireEvent.click(submitBtn);

    await waitFor(() => {
      expect(spyRasterize).toHaveBeenCalledWith(
        expect.objectContaining({
          styleId: "font-pacifico",
          typedText: "N. Hoshino",
        }),
      );
      expect(onApply).toHaveBeenCalledTimes(1);
    });
  });
});

