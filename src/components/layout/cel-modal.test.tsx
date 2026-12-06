// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { CelModal } from "./CelModal";

describe("CelModal accessibility and sizing (Task 3)", () => {
  afterEach(() => {
    cleanup();
  });

  it("supports size='lg', unique aria-labelledby, Escape close, and focus restoration", () => {
    const onClose = vi.fn();
    const { rerender } = render(
      <div>
        <button type="button">Buka Modal</button>
        <CelModal
          open={false}
          size="lg"
          title="Buat Watermark Tulisan"
          onClose={onClose}
        >
          <p>Isi form modal</p>
        </CelModal>
      </div>,
    );

    const trigger = screen.getByRole("button", { name: "Buka Modal" });
    trigger.focus();
    expect(document.activeElement).toBe(trigger);

    rerender(
      <div>
        <button type="button">Buka Modal</button>
        <CelModal
          open
          size="lg"
          title="Buat Watermark Tulisan"
          onClose={onClose}
        >
          <p>Isi form modal</p>
        </CelModal>
      </div>,
    );

    const dialog = screen.getByRole("dialog");
    const titleId = dialog.getAttribute("aria-labelledby");
    expect(titleId).toBeTruthy();
    expect(document.getElementById(titleId!)).not.toBeNull();
    expect(dialog.className).toContain("overflow-y-auto");
    expect(dialog.innerHTML).toContain("max-w-xl");
    expect(dialog.innerHTML).not.toContain("overflow-y-auto p-5");

    const closeBtn = screen.getByRole("button", { name: "Tutup dialog" });
    expect(document.activeElement).toBe(closeBtn);

    fireEvent.keyDown(window, { key: "Tab" });
    expect(document.activeElement).toBe(closeBtn);

    fireEvent.keyDown(window, { key: "Escape" });
    expect(onClose).toHaveBeenCalledTimes(1);

    rerender(
      <div>
        <button type="button">Buka Modal</button>
        <CelModal
          open={false}
          size="lg"
          title="Buat Watermark Tulisan"
          onClose={onClose}
        >
          <p>Isi form modal</p>
        </CelModal>
      </div>,
    );

    expect(document.activeElement).toBe(trigger);
  });

  it("portals dialog directly into document.body so transformed parent cards cannot trap fixed positioning", () => {
    render(
      <aside style={{ transform: "scale(1.004)" }} data-testid="sidebar-card">
        <CelModal open size="lg" title="Modal Portal" onClose={vi.fn()}>
          <p>Konten</p>
        </CelModal>
      </aside>,
    );

    const dialog = screen.getByRole("dialog");
    const sidebar = screen.getByTestId("sidebar-card");
    expect(sidebar.contains(dialog)).toBe(false);
    expect(dialog.parentElement).toBe(document.body);
  });

  it("closes only the topmost stacked modal when Escape is pressed", () => {
    const onCloseParent = vi.fn();
    const onCloseChild = vi.fn();

    render(
      <>
        <CelModal open title="Modal Induk" onClose={onCloseParent}>
          <p>Induk</p>
        </CelModal>
        <CelModal open title="Modal Anak" onClose={onCloseChild}>
          <p>Anak</p>
        </CelModal>
      </>,
    );

    fireEvent.keyDown(window, { key: "Escape" });
    expect(onCloseChild).toHaveBeenCalledTimes(1);
    expect(onCloseParent).not.toHaveBeenCalled();
  });
});

