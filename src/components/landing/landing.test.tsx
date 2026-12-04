import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { LandingView } from "./LandingView";

vi.mock("next/navigation", () => ({
  useRouter: () => ({
    push: vi.fn(),
  }),
}));

describe("LandingView page (T-006)", () => {
  it("renders Anime Cel-Shaded landing copy, Sakuga CTA, register link, and zero Guest Mode", () => {
    const html = renderToStaticMarkup(<LandingView isAuthenticated={false} />);

    expect(html).toContain("Pasang watermark custom gambar dan video langsung di browser");
    expect(html).toContain("<sakuga-button");
    expect(html).toContain("Mulai");
    expect(html).toContain('href="/register"');
    expect(html).toContain('href="/login"');
    expect(html).not.toContain("Mode Tamu");
    expect(html).not.toContain("guest=1");
    expect(html).not.toContain("\u2014");
    expect(html).toContain("var(--stage-checker-bg)");
    expect(html).toContain("var(--hero-panel-border)");
    expect(html).toContain("Watermark");
    expect(html).not.toContain("KIRA STUDIO");
    expect(html).not.toContain("bg-[#262259]");
    expect(html).not.toContain("-mx-2");
    expect(html).toContain("h-9 w-9 sm:h-10 sm:w-10");
    expect(html).toContain("Batas upload gambar editor");
    expect(html).toContain("Koleksi preset watermark akun");
    expect(html).toContain("by Fariez Desain");
    expect(html).not.toContain("Efek Tombol Sakuga VFX");
    expect(html).not.toContain("riwayat hasil");
    expect(html).not.toContain("Kuota");
    expect(html).not.toContain("250 MB");
    expect(html).toContain("flex items-center justify-between gap-3 rounded-xl");
  });

  it("switches primary navigation links to /editor and workspace pages when authenticated", () => {
    const html = renderToStaticMarkup(<LandingView isAuthenticated />);
    expect(html).toContain('href="/editor"');
    expect(html).toContain("Buka Editor");
    expect(html).toContain('href="/presets"');
    expect(html).toContain("Preset Saya");
    expect(html).not.toContain('href="/register"');
  });
});
