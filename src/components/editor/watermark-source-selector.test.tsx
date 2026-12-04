// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { WatermarkFillPicker } from "./WatermarkFillPicker";
import { WatermarkSourceSelector } from "./WatermarkSourceSelector";

describe("WatermarkSourceSelector & WatermarkFillPicker (Task 4)", () => {
  afterEach(() => {
    cleanup();
  });

  it("opens 3-option watermark source menu, fires each action, and closes on Escape", () => {
    const onPickUploadFile = vi.fn();
    const onOpenTextModal = vi.fn();
    const onOpenSignatureModal = vi.fn();
    const onEditActiveGenerated = vi.fn();

    render(
      <WatermarkSourceSelector
        activeKind="text"
        activeName="Tulisan: Studio"
        onPickUploadFile={onPickUploadFile}
        onOpenTextModal={onOpenTextModal}
        onOpenSignatureModal={onOpenSignatureModal}
        onEditActiveGenerated={onEditActiveGenerated}
      />,
    );

    const trigger = screen.getByRole("button", { name: /Sumber watermark/i });
    expect(trigger.getAttribute("aria-expanded")).toBe("false");
    expect(trigger.parentElement?.className).toContain("min-w-0");
    expect(trigger.parentElement?.className).toContain("grid-cols-1");
    expect(trigger.className).toContain("min-w-0");
    expect(trigger.className).toContain("w-full");

    fireEvent.click(trigger);
    expect(trigger.getAttribute("aria-expanded")).toBe("true");
    expect(screen.getByRole("menu").className).toContain(
      "w-[min(16rem,calc(100vw-2rem))]",
    );

    // WebKit/Safari blur with relatedTarget: null must not dismiss menu before click runs
    fireEvent.blur(trigger, { relatedTarget: null });
    expect(trigger.getAttribute("aria-expanded")).toBe("true");

    const uploadItem = screen.getByRole("menuitem", {
      name: /Upload Foto \/ Logo/i,
    });
    const textItem = screen.getByRole("menuitem", { name: /Buat Tulisan/i });
    const sigItem = screen.getByRole("menuitem", {
      name: /Buat Tanda Tangan/i,
    });
    expect(uploadItem).toBeTruthy();
    expect(textItem).toBeTruthy();
    expect(sigItem).toBeTruthy();

    fireEvent.click(textItem);
    expect(onOpenTextModal).toHaveBeenCalledTimes(1);
    expect(trigger.getAttribute("aria-expanded")).toBe("false");

    fireEvent.click(trigger);
    fireEvent.click(screen.getByRole("menuitem", { name: /Buat Tanda Tangan/i }));
    expect(onOpenSignatureModal).toHaveBeenCalledTimes(1);

    fireEvent.click(trigger);
    fireEvent.click(screen.getByRole("menuitem", { name: /Upload Foto \/ Logo/i }));
    expect(onPickUploadFile).toHaveBeenCalledTimes(1);

    fireEvent.click(trigger);
    fireEvent.keyDown(trigger.parentElement!, { key: "ArrowUp" });
    expect(document.activeElement).toBe(
      screen.getByRole("menuitem", { name: /Buat Tanda Tangan/i }),
    );
    fireEvent.keyDown(trigger.parentElement!, { key: "Escape" });
    expect(trigger.getAttribute("aria-expanded")).toBe("false");
    expect(document.activeElement).toBe(trigger);

    const quickEdit = screen.getByRole("button", {
      name: /Ubah Tulisan Aktif/i,
    });
    fireEvent.click(quickEdit);
    expect(onEditActiveGenerated).toHaveBeenCalledTimes(1);
  });

  it("switches between 1 Warna (Solid) and Gradasi in WatermarkFillPicker", () => {
    const onChange = vi.fn();

    const { rerender } = render(
      <WatermarkFillPicker
        idPrefix="test-fill"
        value={{ kind: "solid", color: "#FFFFFF" }}
        onChange={onChange}
      />,
    );

    fireEvent.click(screen.getByRole("radio", { name: /Gradasi/i }));
    expect(onChange).toHaveBeenCalledWith(
      expect.objectContaining({ kind: "gradient" }),
    );

    const radiogroup = screen.getByRole("radiogroup", {
      name: /Mode warna watermark/i,
    });
    fireEvent.keyDown(radiogroup, { key: "ArrowRight" });
    expect(onChange).toHaveBeenCalledTimes(2);

    rerender(
      <WatermarkFillPicker
        idPrefix="test-fill"
        value={{
          kind: "gradient",
          startColor: "#FF5FA8",
          endColor: "#8F8DF7",
          angleDeg: 135,
        }}
        onChange={onChange}
      />,
    );

    expect(screen.getByLabelText("Warna Awal")).toBeTruthy();
    expect(screen.getByLabelText("Pemilih Warna Awal")).toBeTruthy();
    expect(screen.getByLabelText("Warna Akhir")).toBeTruthy();

    fireEvent.click(screen.getByRole("radio", { name: /1 Warna/i }));
    expect(onChange).toHaveBeenCalledWith({
      kind: "solid",
      color: "#FF5FA8",
    });
  });
});
