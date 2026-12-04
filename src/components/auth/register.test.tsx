import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { RegisterForm } from "./RegisterForm";

vi.mock("next/navigation", () => ({
  useRouter: () => ({
    push: vi.fn(),
    refresh: vi.fn(),
  }),
}));

describe("RegisterForm component (T-008)", () => {
  it("renders registration fields, quota summary, Sakuga CTA, and /login link without Guest Mode", () => {
    const html = renderToStaticMarkup(<RegisterForm nextPath="/editor" />);

    expect(html).toContain("Daftar Akun Baru");
    expect(html).toContain("Nama Lengkap / Nama Studio");
    expect(html).toContain("Daftar dengan Google");
    expect(html).toContain("Buat Akun &amp; Buka Editor");
    expect(html).toContain("<sakuga-button");
    expect(html).toContain("Maks 20 preset");
    expect(html).toContain("100% lokal di browser");
    expect(html).not.toContain("Kuota Penyimpanan Privat");
    expect(html).not.toContain("250 MB");
    expect(html).not.toContain("Masa Simpan Riwayat Hasil");
    expect(html).toContain('href="/login?next=%2Feditor"');
    expect(html).not.toContain("Mode Tamu");
    expect(html).not.toContain("\u2014");

    const disabledOAuthHtml = renderToStaticMarkup(
      <RegisterForm nextPath="/editor" googleOAuthEnabled={false} />,
    );
    expect(disabledOAuthHtml).toContain("GOOGLE_CLIENT_ID");

    const oauthErrHtml = renderToStaticMarkup(
      <RegisterForm nextPath="/editor" oauthError="access_denied" />,
    );
    expect(oauthErrHtml).toContain("access_denied");
  });
});
