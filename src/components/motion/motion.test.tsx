// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { CelMotionCard } from "./CelMotionCard";
import { ScrollWordHeading } from "./ScrollWordHeading";
import { SmoothScrollProvider } from "./SmoothScrollProvider";

vi.mock("next/navigation", () => ({
  usePathname: () => "/",
}));

describe("Motion, GSAP ScrollWordHeading & Lenis SmoothScrollProvider", () => {
  afterEach(() => {
    cleanup();
  });

  it("merender SmoothScrollProvider dengan MotionConfig dan children", () => {
    render(
      <SmoothScrollProvider>
        <div data-testid="smooth-child">Konten Halus</div>
      </SmoothScrollProvider>,
    );
    expect(screen.getByTestId("smooth-child").textContent).toBe("Konten Halus");
  });

  it("merender ScrollWordHeading sesuai tag HTML semantik dan kelas", () => {
    render(
      <div>
        <ScrollWordHeading as="h1" className="judul-utama">
          Judul Hero Anime
        </ScrollWordHeading>
        <ScrollWordHeading as="h3" className="judul-kartu">
          Langkah Pertama
        </ScrollWordHeading>
      </div>,
    );

    const h1 = screen.getByRole("heading", { level: 1, name: "Judul Hero Anime" });
    expect(h1.className).toContain("judul-utama");

    const h3 = screen.getByRole("heading", { level: 3, name: "Langkah Pertama" });
    expect(h3.className).toContain("judul-kartu");
  });

  it("merender CelMotionCard dengan varian cel-card, subtle, dan data-lenis-prevent", () => {
    render(
      <div>
        <CelMotionCard as="article" ariaLabel="Kartu Pertama" dataLenisPrevent>
          Isi Kartu Utama
        </CelMotionCard>
        <CelMotionCard as="aside" variant="subtle" ariaLabel="Panel Samping">
          Isi Panel Samping
        </CelMotionCard>
      </div>,
    );

    const article = screen.getByLabelText("Kartu Pertama");
    expect(article.tagName).toBe("ARTICLE");
    expect(article.className).toContain("cel-card");
    expect(article.getAttribute("data-lenis-prevent")).toBe("true");

    const aside = screen.getByLabelText("Panel Samping");
    expect(aside.tagName).toBe("ASIDE");
    expect(aside.className).toContain("cel-card-subtle");
  });
});
