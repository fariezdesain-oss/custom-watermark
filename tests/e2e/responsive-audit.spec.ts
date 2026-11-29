import { expect, test } from "@playwright/test";

const ALL_EIGHT_ROUTES = [
  "/",
  "/login",
  "/register",
  "/editor",
  "/editor/video",
  "/presets",
  "/history",
  "/settings",
];

const VIEWPORTS = [
  { name: "mobile-390x844", width: 390, height: 844 },
  { name: "tablet-768x1024", width: 768, height: 1024 },
  { name: "desktop-1440x900", width: 1440, height: 900 },
];

test.describe("T-029: 8-Page Responsive & Android Touch Audit", () => {
  for (const vp of VIEWPORTS) {
    test(`zero horizontal overflow across all 8 routes at ${vp.name}`, async ({
      page,
    }) => {
      await page.setViewportSize({ width: vp.width, height: vp.height });

      for (const route of ALL_EIGHT_ROUTES) {
        await page.goto(route, { waitUntil: "domcontentloaded" });
        const overflow = await page.evaluate(() => ({
          scrollWidth: document.documentElement.scrollWidth,
          clientWidth: document.documentElement.clientWidth,
        }));
        expect(
          overflow.scrollWidth,
          `Overflow on ${route} at ${vp.name}`,
        ).toBeLessThanOrEqual(overflow.clientWidth);
      }
    });
  }

  test("Android 390x844: touch-action:none on preview, >=44px targets, 76x44 theme switch, and sticky canvas above controls", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto("/editor", { waitUntil: "domcontentloaded" });

    const touchCheck = await page.evaluate(() => {
      const stage = document.querySelector(".cw-stage-surface");
      const box = document.querySelector(".cw-wm-box");
      const handle = document.querySelector(".cw-wm-resize-btn");
      const themeSwitch = document.querySelector(".cw-theme-switch");
      const canvasStage = document.querySelector(".cw-canvas-stage");

      return {
        stageTouch: stage ? getComputedStyle(stage).touchAction : null,
        boxTouch: box ? getComputedStyle(box).touchAction : null,
        handleTouch: handle ? getComputedStyle(handle).touchAction : null,
        themeRect: themeSwitch?.getBoundingClientRect() ?? null,
        canvasPosition: canvasStage
          ? getComputedStyle(canvasStage).position
          : null,
        minButtonHeight: Math.min(
          ...Array.from(
            document.querySelectorAll<HTMLElement>(".nb-btn, .cw-nav-link"),
          ).map((el) => el.getBoundingClientRect().height),
        ),
      };
    });

    expect(touchCheck.stageTouch).toBe("none");
    expect(touchCheck.boxTouch).toBe("none");
    expect(touchCheck.handleTouch).toBe("none");
    expect(touchCheck.canvasPosition).toBe("sticky");
    expect(touchCheck.themeRect?.width).toBeGreaterThanOrEqual(76);
    expect(touchCheck.themeRect?.height).toBeGreaterThanOrEqual(44);
    expect(touchCheck.minButtonHeight).toBeGreaterThanOrEqual(44);
  });
});

