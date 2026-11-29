// @vitest-environment jsdom
import React, { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ThemeProvider } from "@/components/ui/ThemeProvider";
import { ImageEditorClient } from "./ImageEditorClient";
import { VideoEditorClient } from "./VideoEditorClient";

vi.mock("next/navigation", () => ({
  useRouter: () => ({
    push: vi.fn(),
    refresh: vi.fn(),
  }),
}));

vi.mock("@/core/media/canvas-engine", async (importOriginal) => {
  const original =
    await importOriginal<typeof import("@/core/media/canvas-engine")>();
  return {
    ...original,
    readImageDimensions: vi.fn(async () => ({ width: 220, height: 90 })),
  };
});

describe("T-020: Editor & Video Editor Preset Integration", () => {
  let container: HTMLDivElement;
  let root: Root;

  beforeEach(() => {
    (globalThis as Record<string, unknown>).IS_REACT_ACT_ENVIRONMENT = true;
    container = document.createElement("div");
    document.body.appendChild(container);
    root = createRoot(container);

    if (!URL.createObjectURL) {
      URL.createObjectURL = vi.fn(() => "blob:mock-url");
    } else {
      vi.spyOn(URL, "createObjectURL").mockReturnValue("blob:mock-url");
    }
    if (!URL.revokeObjectURL) {
      URL.revokeObjectURL = vi.fn();
    } else {
      vi.spyOn(URL, "revokeObjectURL").mockImplementation(() => {});
    }
  });

  afterEach(async () => {
    await act(async () => {
      root.unmount();
    });
    container.remove();
    vi.restoreAllMocks();
  });

  it("auto-loads Default preset when authenticated user opens /editor and supports 1-click switch", async () => {
    const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url === "/api/watermarks") {
        return new Response(
          JSON.stringify({
            items: [
              {
                id: "11111111-1111-4111-8111-111111111111",
                name: "Logo Utama",
                mime_type: "image/png",
                file_size_bytes: 1200,
                width: 220,
                height: 90,
                is_default: true,
                preview_url: "https://signed.example.test/logo.png",
                created_at: "2026-11-29T10:00:00.000Z",
              },
              {
                id: "22222222-2222-4222-8222-222222222222",
                name: "Stempel Kedua",
                mime_type: "image/png",
                file_size_bytes: 900,
                width: 200,
                height: 80,
                is_default: false,
                preview_url: "https://signed.example.test/stamp.png",
                created_at: "2026-11-29T09:00:00.000Z",
              },
            ],
            usage: {
              used_bytes: 2100,
              storage_quota_bytes: 262_144_000,
              preset_count: 2,
              max_presets: 20,
            },
          }),
          { status: 200 },
        );
      }
      return new Response(new Blob(["png-bytes"], { type: "image/png" }), {
        status: 200,
      });
    });
    vi.stubGlobal("fetch", fetchMock);

    await act(async () => {
      root.render(
        <ThemeProvider>
          <ImageEditorClient isAuthenticated />
        </ThemeProvider>,
      );
    });
    await act(async () => {
      await Promise.resolve();
      await Promise.resolve();
    });

    expect(container.textContent).toContain("Aktif: Logo Utama");
    expect(container.textContent).toContain("Stempel Kedua");

    const secondPresetBtn = container.querySelector(
      'button[aria-label="Pakai preset Stempel Kedua"]',
    ) as HTMLButtonElement | null;
    expect(secondPresetBtn).not.toBeNull();
    await act(async () => {
      secondPresetBtn?.click();
      await Promise.resolve();
      await Promise.resolve();
    });

    expect(container.textContent).toContain("Aktif: Stempel Kedua");
  });

  it("auto-loads Default preset on /editor/video and uploads preset on Simpan Preset", async () => {
    const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      if (url === "/api/watermarks" && !init?.method) {
        return new Response(
          JSON.stringify({
            items: [
              {
                id: "11111111-1111-4111-8111-111111111111",
                name: "Logo Video",
                mime_type: "image/png",
                file_size_bytes: 1200,
                width: 220,
                height: 90,
                is_default: true,
                preview_url: "https://signed.example.test/video-logo.png",
                created_at: "2026-11-29T10:00:00.000Z",
              },
            ],
            usage: {
              used_bytes: 1200,
              storage_quota_bytes: 262_144_000,
              preset_count: 1,
              max_presets: 20,
            },
          }),
          { status: 200 },
        );
      }
      if (url === "/api/watermarks/presign") {
        return new Response(
          JSON.stringify({
            upload_token: "tok",
            storage_key: "watermarks/u/11111111-1111-4111-8111-111111111111.png",
            upload_url: "https://r2.example.test/put",
            expires_in_seconds: 600,
          }),
          { status: 200 },
        );
      }
      if (url === "https://r2.example.test/put") {
        return new Response(null, { status: 200 });
      }
      if (url === "/api/watermarks/confirm") {
        return new Response(
          JSON.stringify({
            item: {
              id: "33333333-3333-4333-8333-333333333333",
              name: "Logo Video Baru",
              mime_type: "image/png",
              file_size_bytes: 9,
              width: 220,
              height: 90,
              is_default: false,
              preview_url: "https://signed.example.test/new.png",
              created_at: "2026-11-29T10:10:00.000Z",
            },
          }),
          { status: 201 },
        );
      }
      return new Response(new Blob(["png-bytes"], { type: "image/png" }), {
        status: 200,
      });
    });
    vi.stubGlobal("fetch", fetchMock);

    await act(async () => {
      root.render(
        <ThemeProvider>
          <VideoEditorClient isAuthenticated />
        </ThemeProvider>,
      );
    });
    await act(async () => {
      await Promise.resolve();
      await Promise.resolve();
    });

    expect(container.textContent).toContain("Aktif: Logo Video");

    const openSaveBtn = Array.from(container.querySelectorAll("button")).find(
      (b) => b.textContent?.trim() === "Simpan Preset",
    );
    await act(async () => {
      openSaveBtn?.click();
    });

    const saveConfirmBtn = Array.from(document.body.querySelectorAll("button")).find(
      (b) => b.textContent?.trim() === "Simpan ke Preset Saya",
    );
    await act(async () => {
      saveConfirmBtn?.click();
      await Promise.resolve();
      await Promise.resolve();
    });

    expect(fetchMock).toHaveBeenCalledWith(
      "/api/watermarks/presign",
      expect.objectContaining({ method: "POST" }),
    );
    expect(fetchMock).toHaveBeenCalledWith(
      "/api/watermarks/confirm",
      expect.objectContaining({ method: "POST" }),
    );
  });
});

