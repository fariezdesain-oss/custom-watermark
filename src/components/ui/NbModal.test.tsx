// @vitest-environment jsdom
import React, { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { NbModal } from "./NbModal";
import { ThemeProvider, ThemeSwitch } from "./ThemeProvider";

// Tell React 19 testing environment that act is active
(globalThis as Record<string, unknown>).IS_REACT_ACT_ENVIRONMENT = true;

describe("NbModal & ThemeSwitch", () => {
  let container: HTMLDivElement;
  let root: Root;

  beforeEach(() => {
    container = document.createElement("div");
    document.body.appendChild(container);
    root = createRoot(container);
    localStorage.clear();
    document.documentElement.dataset.theme = "light";
  });

  afterEach(() => {
    act(() => {
      root.unmount();
    });
    container.remove();
  });

  it("renders accessible dialog with focus trap and closes on Escape", () => {
    const onClose = vi.fn();

    act(() => {
      root.render(
        <NbModal
          open={true}
          onClose={onClose}
          title="Konfirmasi Hapus"
          variant="confirm"
          footer={
            <>
              <button type="button" data-testid="cancel-btn">
                Batal
              </button>
              <button type="button" data-testid="confirm-btn">
                Hapus
              </button>
            </>
          }
        >
          <p>Isi konfirmasi</p>
        </NbModal>
      );
    });

    const dialog = container.querySelector('[role="dialog"]');
    expect(dialog).not.toBeNull();
    expect(dialog?.getAttribute("aria-modal")).toBe("true");
    expect(dialog?.classList.contains("vk-confirm")).toBe(true);

    const labelledBy = dialog?.getAttribute("aria-labelledby");
    expect(labelledBy).toBeTruthy();
    expect(document.getElementById(labelledBy!)?.textContent).toBe("Konfirmasi Hapus");

    // Focus trap cycles forward from last button back to first button
    const buttons = Array.from(dialog!.querySelectorAll("button"));
    const firstBtn = buttons[0]!;
    const lastBtn = buttons[buttons.length - 1]!;
    lastBtn.focus();
    expect(document.activeElement).toBe(lastBtn);

    act(() => {
      document.dispatchEvent(new KeyboardEvent("keydown", { key: "Tab", bubbles: true }));
    });
    expect(document.activeElement).toBe(firstBtn);

    // Shift+Tab wraps backward from first to last
    act(() => {
      document.dispatchEvent(
        new KeyboardEvent("keydown", { key: "Tab", shiftKey: true, bubbles: true })
      );
    });
    expect(document.activeElement).toBe(lastBtn);

    // Escape triggers onClose
    act(() => {
      document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
    });
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it("toggles light and dark theme and persists to localStorage", () => {
    act(() => {
      root.render(
        <ThemeProvider>
          <ThemeSwitch />
        </ThemeProvider>
      );
    });

    const input = container.querySelector<HTMLInputElement>('input[role="switch"]');
    expect(input).not.toBeNull();
    expect(input?.checked).toBe(false);
    expect(document.documentElement.dataset.theme).toBe("light");

    act(() => {
      input!.click();
    });

    expect(input?.checked).toBe(true);
    expect(document.documentElement.dataset.theme).toBe("dark");
    expect(localStorage.getItem("cw-theme")).toBe("dark");
  });
});

