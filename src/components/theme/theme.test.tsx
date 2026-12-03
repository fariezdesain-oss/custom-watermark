// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { useStudioTheme } from "@/lib/theme";
import { THEME_STORAGE_KEY } from "@/lib/theme-storage";
import { THEME_INIT_SCRIPT, ThemeProvider } from "./ThemeProvider";

function ThemeProbe() {
  const { theme, setTheme, toggleLightDark } = useStudioTheme();
  return (
    <div>
      <span data-testid="active-theme">{theme}</span>
      <button type="button" onClick={toggleLightDark}>
        Toggle
      </button>
      <button type="button" onClick={() => setTheme("system")}>
        System
      </button>
      <button
        type="button"
        onClick={() => setTheme("light", { syncServer: false })}
      >
        LocalOnlyLight
      </button>
    </div>
  );
}

describe("ThemeProvider & anti-flicker script (T-020)", () => {
  beforeEach(() => {
    window.localStorage.clear();
    document.documentElement.dataset.theme = "system";
    vi.restoreAllMocks();
  });

  afterEach(() => {
    cleanup();
  });

  it("skrip anti-flicker langsung membaca localStorage sebelum render pertama", () => {
    window.localStorage.setItem(THEME_STORAGE_KEY, "dark");
    const runInit = new Function(THEME_INIT_SCRIPT);
    runInit();

    expect(document.documentElement.dataset.theme).toBe("dark");
    expect(document.documentElement.style.colorScheme).toBe("dark");
  });

  it("menyinkronkan toggle tema ke localStorage dan PATCH /api/settings di rute workspace", async () => {
    window.history.pushState({}, "", "/editor");
    const fetchMock = vi.fn<
      (input: RequestInfo | URL, init?: RequestInit) => Promise<Response>
    >(async () => new Response(JSON.stringify({ ok: true }), { status: 200 }));
    vi.stubGlobal("fetch", fetchMock);

    render(
      <ThemeProvider initialTheme="light">
        <ThemeProbe />
      </ThemeProvider>,
    );

    fireEvent.click(screen.getByRole("button", { name: "Toggle" }));

    expect(screen.getByTestId("active-theme").textContent).toBe("dark");
    expect(window.localStorage.getItem(THEME_STORAGE_KEY)).toBe("dark");
    expect(document.documentElement.dataset.theme).toBe("dark");

    await waitFor(() => {
      expect(
        fetchMock.mock.calls.some(
          ([url, init]) =>
            String(url) === "/api/settings" &&
            (init as RequestInit | undefined)?.method === "PATCH" &&
            String((init as RequestInit | undefined)?.body).includes(
              '"theme":"dark"',
            ),
        ),
      ).toBe(true);
    });
  });

  it("memulihkan tema dari /api/settings saat localStorage kosong dan menghormati syncServer: false", async () => {
    window.history.pushState({}, "", "/editor");
    const fetchMock = vi.fn<
      (input: RequestInfo | URL, init?: RequestInit) => Promise<Response>
    >(async () =>
      new Response(
        JSON.stringify({ settings: { theme: "dark" } }),
        { status: 200 },
      ),
    );
    vi.stubGlobal("fetch", fetchMock);

    render(
      <ThemeProvider initialTheme="system">
        <ThemeProbe />
      </ThemeProvider>,
    );

    await waitFor(() => {
      expect(screen.getByTestId("active-theme").textContent).toBe("dark");
      expect(window.localStorage.getItem(THEME_STORAGE_KEY)).toBe("dark");
    });

    const getCallsBefore = fetchMock.mock.calls.length;
    fireEvent.click(screen.getByRole("button", { name: "LocalOnlyLight" }));
    expect(screen.getByTestId("active-theme").textContent).toBe("light");
    expect(fetchMock.mock.calls.length).toBe(getCallsBefore);
  });
});
