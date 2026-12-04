// @vitest-environment jsdom
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { DEFAULT_TEXT_WATERMARK_SPEC } from "@/core/domain/watermark-asset";
import * as rasterizer from "@/core/watermark/rasterizer";
import { TextWatermarkModal } from "./TextWatermarkModal";

describe("TextWatermarkModal (Task 5)", () => {
  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
  });

  it("shows validation error on empty text and submits valid text + font + gradient", async () => {
    const spyRasterize = vi
      .spyOn(rasterizer, "rasterizeTextWatermark")
      .mockResolvedValue({
        blob: new Blob(["png"], { type: "image/png" }),
        width: 800,
        height: 240,
        name: "Tulisan: Studio Kira",
      });

    const onApply = vi.fn();
    const onClose = vi.fn();

    render(
      <TextWatermarkModal
        open
        initialSpec={{
          ...DEFAULT_TEXT_WATERMARK_SPEC,
          text: "",
        }}
        onClose={onClose}
        onApply={onApply}
      />,
    );

    const cancelBtn = screen.getByText("Batal").closest("sakuga-button");
    expect(cancelBtn).not.toBeNull();
    expect(cancelBtn?.getAttribute("variant")).toBe("secondary");
    expect(cancelBtn?.className).toContain("sakuga-btn-mini");

    const submitBtn = screen.getByText("Terapkan Tulisan").closest("sakuga-button")!;
    expect(submitBtn.className).toContain("sakuga-btn-mini");
    fireEvent.click(submitBtn);

    const alertBanner = await screen.findByRole("alert");
    expect(alertBanner.textContent).toContain(
      "Tulis teks watermark terlebih dahulu.",
    );
    expect(alertBanner.textContent).not.toContain("[");
    expect(alertBanner.textContent).not.toContain('"code"');
    expect(spyRasterize).not.toHaveBeenCalled();

    const textarea = screen.getByLabelText(/Isi Teks Watermark/i);
    fireEvent.change(textarea, { target: { value: "Studio Kira" } });

    const fontGroup = screen.getByRole("group", {
      name: /Pilihan gaya huruf watermark/i,
    });
    expect(fontGroup.querySelectorAll("button").length).toBe(6);

    const expandBtn = screen.getByRole("button", {
      name: /Tampilkan Semua \(30\)/i,
    });
    fireEvent.click(expandBtn);
    expect(fontGroup.querySelectorAll("button").length).toBe(30);
    // Scroll cap belongs on the outer wrapper, not directly on the CSS grid group, so tall mobile buttons never clip.
    expect(fontGroup.className).not.toContain("max-h-60");
    expect(fontGroup.parentElement?.className).toContain("overflow-y-auto");
    const outfitBtn = screen.getByRole("button", { name: /Outfit Sleek/i });
    expect(outfitBtn.className).toContain("h-auto");
    expect(outfitBtn.className).toContain("overflow-hidden");

    fireEvent.click(screen.getByRole("button", { name: /Editorial Miring/i }));
    fireEvent.click(screen.getByRole("radio", { name: /Gradasi/i }));

    fireEvent.click(submitBtn);

    await waitFor(() => {
      expect(spyRasterize).toHaveBeenCalledWith(
        expect.objectContaining({
          text: "Studio Kira",
          fontId: "editorial-italic",
          fill: expect.objectContaining({ kind: "gradient" }),
        }),
      );
      expect(onApply).toHaveBeenCalledTimes(1);
      expect(onClose).toHaveBeenCalledTimes(1);
    });
  });
});

