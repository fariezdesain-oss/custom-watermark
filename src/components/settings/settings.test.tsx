// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { MAX_PRESET_COUNT, USER_STORAGE_QUOTA_BYTES } from "@/core/constants";
import type { ClientSettingsSnapshot } from "@/core/domain/settings-mapper";
import { SettingsWorkspace } from "./SettingsWorkspace";

const pushMock = vi.fn();
const refreshMock = vi.fn();

vi.mock("next/navigation", () => ({
  usePathname: () => "/settings",
  useRouter: () => ({ push: pushMock, refresh: refreshMock }),
}));

const INITIAL_SNAPSHOT: ClientSettingsSnapshot = {
  profile: {
    id: "usr-1",
    email: "rina@studio.id",
    display_name: "Rina Studio Foto",
    avatar_url: null,
  },
  settings: {
    theme: "light",
    default_watermark_id: null,
    default_mode: "single",
    default_position_preset: "bottom-right",
    default_x_ratio: 0.9,
    default_y_ratio: 0.9,
    default_scale_percent: 22,
    default_opacity: 78,
    default_margin_percent: 4,
    default_rotation_deg: 0,
    default_tile_spacing_percent: 25,
    default_image_format: "png",
  },
  usage: {
    used_bytes: 20 * 1024 * 1024,
    storage_quota_bytes: USER_STORAGE_QUOTA_BYTES,
    preset_count: 3,
    max_presets: MAX_PRESET_COUNT,
  },
};

describe("SettingsWorkspace (/settings) T-019", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    pushMock.mockReset();
    refreshMock.mockReset();
  });

  afterEach(() => {
    cleanup();
  });

  it("menyimpan pengaturan default lewat PATCH /api/settings dan menangani tema + logout lokal/global", async () => {
    const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = typeof input === "string" ? input : input.toString();

      if (url === "/api/settings" && init?.method === "PATCH") {
        const body = JSON.parse(String(init.body)) as Record<string, unknown>;
        return new Response(
          JSON.stringify({
            profile: {
              ...INITIAL_SNAPSHOT.profile,
              display_name:
                typeof body.display_name === "string"
                  ? body.display_name
                  : INITIAL_SNAPSHOT.profile.display_name,
            },
            settings: {
              ...INITIAL_SNAPSHOT.settings,
              ...body,
            },
            usage: INITIAL_SNAPSHOT.usage,
          }),
          { status: 200 },
        );
      }

      if (url === "/api/auth/logout" && init?.method === "POST") {
        return new Response(JSON.stringify({ ok: true }), { status: 200 });
      }

      return new Response(JSON.stringify(INITIAL_SNAPSHOT), { status: 200 });
    });

    vi.stubGlobal("fetch", fetchMock);

    render(<SettingsWorkspace initialSnapshot={INITIAL_SNAPSHOT} />);

    expect(screen.getByText("Rina Studio Foto")).toBeTruthy();
    const managePresetBtn = screen
      .getByText("Kelola Preset Watermark")
      .closest("sakuga-button");
    expect(managePresetBtn).not.toBeNull();
    expect(managePresetBtn?.getAttribute("variant")).toBe("secondary");
    expect(managePresetBtn?.className).toContain("sakuga-btn-compact");
    fireEvent.click(managePresetBtn!);
    expect(pushMock).toHaveBeenCalledWith("/presets");
    pushMock.mockClear();
    expect(screen.queryByText(/Kuota Penyimpanan/i)).toBeNull();
    expect(screen.queryByText(/250 MB/i)).toBeNull();
    expect(screen.getByText("3 / 20 preset")).toBeTruthy();
    expect(
      screen.queryByText(/Otomatis simpan ke Akun/i),
    ).toBeNull();

    // Update scale & save default settings
    const saveBtn = screen
      .getByText("Simpan Pengaturan Default")
      .closest("sakuga-button");
    expect(saveBtn?.className).toContain("w-full sm:w-auto");
    const navEl = document.querySelector('nav[aria-label="Navigasi utama"]');
    expect(navEl?.className).toContain("lg:flex");
    const themeSwitchGroup = screen.getByRole("group", {
      name: "Saklar tema terang dan gelap",
    });
    expect(themeSwitchGroup.className).toContain("gap-3");
    expect(themeSwitchGroup.className).toContain("sm:gap-4");
    const lightIconBtn = screen.getByRole("button", {
      name: "Aktifkan mode terang",
    });
    const darkIconBtn = screen.getByRole("button", {
      name: "Aktifkan mode gelap",
    });
    expect(lightIconBtn.textContent?.trim()).toBe("");
    expect(darkIconBtn.textContent?.trim()).toBe("");
    expect(lightIconBtn.querySelector("svg")).toBeTruthy();
    expect(darkIconBtn.querySelector("svg")).toBeTruthy();
    const balancedStage = themeSwitchGroup.querySelector(".sakuga-toggle-stage-balanced");
    expect(balancedStage).toBeTruthy();
    expect(balancedStage?.parentElement?.className).toContain("sakuga-toggle-full-box");
    expect(balancedStage?.getAttribute("data-theme-anim")).toBe("idle");

    const scaleInput = screen.getByLabelText("Ukuran Default (% lebar)");
    fireEvent.change(scaleInput, { target: { value: "35" } });
    fireEvent.click(screen.getByText("Simpan Pengaturan Default"));

    await waitFor(() => {
      expect(
        screen.getByText(/Pengaturan default watermark dan tema akun berhasil disimpan/i),
      ).toBeTruthy();
    });

    const patchCalls = fetchMock.mock.calls.filter(
      ([u, opts]) => String(u) === "/api/settings" && opts?.method === "PATCH",
    );
    expect(patchCalls.length).toBeGreaterThan(0);
    expect(String(patchCalls[0]?.[1]?.body)).toContain(
      '"default_scale_percent":35',
    );

    // Switch theme to dark via Moon/Gelap control -> triggers one-shot dark animation
    fireEvent.click(screen.getByRole("button", { name: "Aktifkan mode gelap" }));
    await waitFor(() => {
      expect(document.documentElement.dataset.theme).toBe("dark");
      expect(
        themeSwitchGroup
          .querySelector(".sakuga-toggle-stage-balanced")
          ?.getAttribute("data-theme-anim"),
      ).toBe("to-dark");
    });

    // Switch back to light -> triggers one-shot sun animation
    fireEvent.click(screen.getByRole("button", { name: "Aktifkan mode terang" }));
    await waitFor(() => {
      expect(document.documentElement.dataset.theme).toBe("light");
      expect(
        themeSwitchGroup
          .querySelector(".sakuga-toggle-stage-balanced")
          ?.getAttribute("data-theme-anim"),
      ).toBe("to-light");
    });

    // Global logout -> /api/auth/logout scope global & redirect /login
    fireEvent.click(screen.getByRole("button", { name: /Logout Semua Perangkat/i }));
    await waitFor(() => {
      expect(
        fetchMock.mock.calls.some(
          ([u, opts]) =>
            String(u) === "/api/auth/logout" &&
            String(opts?.body).includes('"scope":"global"'),
        ),
      ).toBe(true);
      expect(pushMock).toHaveBeenCalledWith("/login");
    });
  });

  it("menolak simpan pengaturan saat nama tampilan akun dikosongkan (< 2 karakter)", async () => {
    const fetchMock = vi.fn(async () =>
      new Response(JSON.stringify(INITIAL_SNAPSHOT), { status: 200 }),
    );
    vi.stubGlobal("fetch", fetchMock);

    render(<SettingsWorkspace initialSnapshot={INITIAL_SNAPSHOT} />);

    const nameInput = screen.getByLabelText("Nama Tampilan Akun");
    fireEvent.change(nameInput, { target: { value: "   " } });
    fireEvent.click(screen.getByText("Simpan Pengaturan Default"));

    await waitFor(() => {
      expect(
        screen.getByText("Nama tampilan akun minimal 2 karakter."),
      ).toBeTruthy();
    });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("menampilkan tombol Logout di samping Kelola Preset Watermark untuk mobile dan desktop serta memanggil logout lokal", async () => {
    const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = typeof input === "string" ? input : input.toString();
      if (url === "/api/auth/logout" && init?.method === "POST") {
        return new Response(JSON.stringify({ ok: true }), { status: 200 });
      }
      return new Response(JSON.stringify(INITIAL_SNAPSHOT), { status: 200 });
    });
    vi.stubGlobal("fetch", fetchMock);

    render(<SettingsWorkspace initialSnapshot={INITIAL_SNAPSHOT} />);

    const managePresetBtn = screen
      .getByText("Kelola Preset Watermark")
      .closest("sakuga-button");
    const logoutBtn = screen.getByRole("button", { name: /^Logout$/i });

    expect(managePresetBtn).not.toBeNull();
    expect(logoutBtn.className).not.toContain("sm:hidden");
    expect(logoutBtn.className).not.toContain("hidden");
    expect(logoutBtn.parentElement).toBe(managePresetBtn?.parentElement);

    fireEvent.click(logoutBtn);

    await waitFor(() => {
      expect(
        fetchMock.mock.calls.some(
          ([u, opts]) =>
            String(u) === "/api/auth/logout" &&
            String(opts?.body).includes('"scope":"local"'),
        ),
      ).toBe(true);
      expect(pushMock).toHaveBeenCalledWith("/login");
    });
  });
});
