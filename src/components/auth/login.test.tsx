import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { LoginForm } from "./LoginForm";

vi.mock("next/navigation", () => ({
  useRouter: () => ({
    push: vi.fn(),
    refresh: vi.fn(),
  }),
}));

describe("LoginForm component (T-007)", () => {
  it("renders email/password inputs, Google OAuth, Sakuga button, and register link without Guest Mode", () => {
    const html = renderToStaticMarkup(
      <LoginForm nextPath="/editor" redirectReason="/editor" />,
    );

    expect(html).toContain("Masuk ke Watermark Studio");
    expect(html).toContain("Masuk dengan Google");
    expect(html).toContain("Masuk ke Editor");
    expect(html).toContain("by Fariez Desain");
    expect(html).toContain("<sakuga-button");
    expect(html).toContain('href="/register?next=%2Feditor"');
    expect(html).toContain("Silakan masuk terlebih dahulu sebelum membuka /editor");
    expect(html).not.toContain("Mode Tamu");
    expect(html).not.toContain("guest=1");
    expect(html).not.toContain("riwayat");
    expect(html).not.toContain("\u2014");

    const disabledOAuthHtml = renderToStaticMarkup(
      <LoginForm
        nextPath="/editor"
        redirectReason={null}
        googleOAuthEnabled={false}
      />,
    );
    expect(disabledOAuthHtml).toContain("GOOGLE_CLIENT_ID");

    const oauthErrHtml = renderToStaticMarkup(
      <LoginForm
        nextPath="/editor"
        redirectReason={null}
        oauthError="access_denied"
      />,
    );
    expect(oauthErrHtml).toContain("access_denied");
  });
});
