import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

const rootDir = process.cwd();

describe("Anime Cel-Shaded & Sakuga VFX foundation (T-002)", () => {
  it("keeps verbatim Sakuga button.js, slider.js, toggle.js, progress.js, and toast.js in public/", () => {
    const buttonJs = readFileSync(path.join(rootDir, "public", "button.js"), "utf8");
    const sliderJs = readFileSync(path.join(rootDir, "public", "slider.js"), "utf8");
    const toggleJs = readFileSync(path.join(rootDir, "public", "toggle.js"), "utf8");
    const progressJs = readFileSync(path.join(rootDir, "public", "progress.js"), "utf8");
    const toastJs = readFileSync(path.join(rootDir, "public", "toast.js"), "utf8");

    expect(buttonJs).toContain("fx.define('sakuga-button', SakugaButton)");
    expect(buttonJs).toContain("SakugaButton");
    expect(sliderJs).toContain("fx.define('sakuga-slider', SakugaSlider)");
    expect(sliderJs).toContain("SakugaSlider");
    expect(toggleJs).toContain("fx.define('sakuga-toggle', SakugaToggle)");
    expect(toggleJs).toContain("SakugaToggle");
    expect(progressJs).toContain("fx.define('sakuga-progress', SakugaProgress)");
    expect(progressJs).toContain("SakugaProgress");
    expect(toastJs).toContain("fx.define('sakuga-toast', SakugaToast)");
    expect(toastJs).toContain("SakugaToast");
  });

  it("loads /button.js, /slider.js, /toggle.js, /progress.js, and /toast.js in layout.tsx via plain defer scripts", () => {
    const layoutSource = readFileSync(
      path.join(rootDir, "src", "app", "layout.tsx"),
      "utf8",
    );

    expect(layoutSource).toContain('<script src="/button.js" defer />');
    expect(layoutSource).toContain('<script src="/slider.js" defer />');
    expect(layoutSource).toContain('<script src="/toggle.js" defer />');
    expect(layoutSource).toContain('<script src="/progress.js" defer />');
    expect(layoutSource).toContain('<script src="/toast.js" defer />');
    expect(layoutSource).not.toContain('type="module"');
  });

  it("defines Anime Cel-Shaded Light/Dark tokens and Sakuga CSS variables", () => {
    const css = readFileSync(
      path.join(rootDir, "src", "app", "globals.css"),
      "utf8",
    );

    expect(css).toContain("--vk-color-bg: #FFF8F3");
    expect(css).toContain("--vk-color-bg: #13112B");
    expect(css).toContain("--sk-acc: #FF5FA8");
    expect(css).toContain("--sk-pri: #8F8DF7");
    expect(css).toContain("--sk-slider-width: 100%");
    expect(css).toContain("prefers-reduced-motion: reduce");
    expect(css).toContain('sakuga-button[data-full="true"]::part(button)');
    expect(css).toContain("sakuga-button.sakuga-btn-compact::part(button)");
    expect(css).toContain("sakuga-toast");
    expect(css).toContain('sakuga-toast[data-active="true"]');
    expect(css).toContain(".sakuga-toggle-full-box");
    expect(css).toContain(".sakuga-toggle-stage-balanced");
    expect(css).toContain("@keyframes sakuga-sun-pop");
    expect(css).toContain("@keyframes sakuga-moon-swing");
    expect(css).not.toContain("infinite");
    expect(css).not.toContain("\u2014");
  });
});
