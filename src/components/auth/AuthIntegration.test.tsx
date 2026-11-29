// @vitest-environment jsdom
import React, { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ThemeProvider } from "@/components/ui/ThemeProvider";
import { LoginView } from "./LoginView";
import { RegisterView } from "./RegisterView";
import { GuestUpgradeModal } from "./GuestUpgradeModal";

(globalThis as Record<string, unknown>).IS_REACT_ACT_ENVIRONMENT = true;

const pushMock = vi.fn();
const refreshMock = vi.fn();

vi.mock("next/navigation", () => ({
  useRouter: () => ({
    push: pushMock,
    refresh: refreshMock,
  }),
}));

function setInputValue(input: HTMLInputElement, value: string) {
  const setter = Object.getOwnPropertyDescriptor(
    window.HTMLInputElement.prototype,
    "value"
  )?.set;
  setter?.call(input, value);
  input.dispatchEvent(new Event("input", { bubbles: true }));
}

describe("Login, Register & GuestUpgradeModal integration (T-009)", () => {
  let container: HTMLDivElement;
  let root: Root;

  beforeEach(() => {
    container = document.createElement("div");
    document.body.appendChild(container);
    root = createRoot(container);
    pushMock.mockReset();
    refreshMock.mockReset();
  });

  afterEach(() => {
    act(() => {
      root.unmount();
    });
    container.remove();
    vi.restoreAllMocks();
  });

  it("submits /login to /api/auth/login and redirects to /editor on success", async () => {
    const fetchMock = vi.fn(async () =>
      new Response(
        JSON.stringify({
          user: { id: "u1", email: "budi@example.com", display_name: "Budi" },
        }),
        { status: 200 }
      )
    );
    vi.stubGlobal("fetch", fetchMock);

    act(() => {
      root.render(
        <ThemeProvider>
          <LoginView />
        </ThemeProvider>
      );
    });

    const emailInput = container.querySelector<HTMLInputElement>("#login-email")!;
    const passInput = container.querySelector<HTMLInputElement>("#login-password")!;
    const form = container.querySelector("form")!;

    act(() => {
      setInputValue(emailInput, "budi@example.com");
      setInputValue(passInput, "rahasia123");
    });

    await act(async () => {
      form.dispatchEvent(new Event("submit", { bubbles: true, cancelable: true }));
    });

    expect(fetchMock).toHaveBeenCalledWith(
      "/api/auth/login",
      expect.objectContaining({ method: "POST" })
    );
    expect(pushMock).toHaveBeenCalledWith("/editor");
  });

  it("shows Indonesian error message when /api/auth/register returns 409", async () => {
    const fetchMock = vi.fn(async () =>
      new Response(
        JSON.stringify({
          error: {
            code: "EMAIL_ALREADY_REGISTERED",
            message: "Email ini sudah terdaftar. Silakan masuk menggunakan akun Anda.",
          },
        }),
        { status: 409 }
      )
    );
    vi.stubGlobal("fetch", fetchMock);

    act(() => {
      root.render(
        <ThemeProvider>
          <RegisterView />
        </ThemeProvider>
      );
    });

    act(() => {
      setInputValue(container.querySelector("#reg-nama")!, "Budi");
      setInputValue(container.querySelector("#reg-email")!, "budi@example.com");
      setInputValue(container.querySelector("#reg-password")!, "rahasia123");
      setInputValue(container.querySelector("#reg-confirm")!, "rahasia123");
    });

    await act(async () => {
      container
        .querySelector("form")!
        .dispatchEvent(new Event("submit", { bubbles: true, cancelable: true }));
    });

    const alertBox = container.querySelector('[data-state="error"]');
    expect(alertBox?.textContent).toContain("Email ini sudah terdaftar");
    expect(pushMock).not.toHaveBeenCalled();
  });

  it("renders GuestUpgradeModal with login/register options and close action", () => {
    const onClose = vi.fn();
    act(() => {
      root.render(
        <GuestUpgradeModal
          open={true}
          reason="preset"
          onClose={onClose}
        />
      );
    });

    const dialog = container.querySelector('[role="dialog"]');
    expect(dialog).not.toBeNull();
    expect(dialog?.textContent).toContain("Simpan Preset Watermark");
    expect(dialog?.querySelector('a[href^="/login"]')).not.toBeNull();
    expect(dialog?.querySelector('a[href="/register"]')).not.toBeNull();

    const stayBtn = Array.from(dialog!.querySelectorAll("button")).find((b) =>
      b.textContent?.includes("Tetap di Mode Tamu")
    );
    expect(stayBtn).toBeTruthy();
    act(() => {
      stayBtn!.click();
    });
    expect(onClose).toHaveBeenCalledTimes(1);
  });
});

