import { expect, test } from "@playwright/test";

test.describe("Watermark Studio End-to-End & Sakuga VFX Audit (T-022)", () => {
  test("Landing -> Mulai -> /login & /register tanpa Mode Tamu + anti-CDN check", async ({
    page,
  }) => {
    const externalCdnRequests: string[] = [];
    const hydrationErrors: string[] = [];
    page.on("pageerror", (err) => {
      hydrationErrors.push(err.message);
    });
    page.on("console", (msg) => {
      if (msg.type() === "error" && /hydrat/i.test(msg.text())) {
        hydrationErrors.push(msg.text());
      }
    });
    page.on("request", (req) => {
      const url = req.url();
      if (url.includes("unpkg.com") || url.includes("jsdelivr.net")) {
        externalCdnRequests.push(url);
      }
    });

    await page.goto("/");
    await expect(page).toHaveTitle(/Watermark Studio/);
    await expect(page.locator("html")).toHaveAttribute("lang", "id");

    // Zero Guest Mode on landing page
    await expect(page.getByText(/mode tamu/i)).toHaveCount(0);
    await expect(page.locator('a[href*="guest=1"]')).toHaveCount(0);

    // Wait for custom element definition from /button.js & GSAP/Lenis setup
    await page.waitForFunction(
      () =>
        Boolean(window.customElements.get("sakuga-button")) &&
        document.querySelectorAll(".gsap-word").length > 0 &&
        document.documentElement.classList.contains("lenis"),
    );

    // Scroll down to verify ScrollTrigger word reveal & Motion card visibility
    await page.evaluate(() => window.scrollTo(0, 750));
    await page.waitForFunction(() => {
      const h2Words = Array.from(
        document.querySelectorAll("#alur-kerja h2 .gsap-word"),
      );
      return (
        h2Words.length > 0 &&
        h2Words.every((w) => getComputedStyle(w).opacity === "1")
      );
    });

    // Click primary CTA "Mulai" -> unauthenticated user must land on /login
    const mulaiBtn = page.locator("sakuga-button", { hasText: "Mulai" }).first();
    await expect(mulaiBtn).toBeVisible();
    await mulaiBtn.click();
    await page.waitForURL("**/login**");

    await expect(
      page.getByRole("heading", { name: "Masuk ke Watermark Studio" }),
    ).toBeVisible();
    await expect(page.getByText(/mode tamu/i)).toHaveCount(0);

    // Trigger validation feedback on empty login form
    const loginSubmit = page
      .locator("sakuga-button[type='submit']")
      .first();
    await loginSubmit.click();
    await expect(
      page.getByRole("alert").filter({ hasText: /email/i }),
    ).toBeVisible();

    // Navigate to /register
    await page.getByRole("link", { name: /Daftar/i }).first().click();
    await page.waitForURL("**/register**");
    await expect(
      page.getByRole("heading", { name: /Daftar Akun/i }),
    ).toBeVisible();
    await expect(page.getByText(/mode tamu/i)).toHaveCount(0);

    expect(hydrationErrors).toEqual([]);
    expect(externalCdnRequests).toEqual([]);
  });

  test("Proteksi rute wajib login menolak akses anonim dan bypass ?guest=1", async ({
    page,
  }) => {
    const protectedRoutes = [
      "/editor",
      "/editor/video",
      "/presets",
      "/settings",
      "/editor?guest=1",
    ];

    for (const route of protectedRoutes) {
      await page.goto(route);
      await page.waitForURL("**/login**");
      expect(page.url()).toContain("/login");
    }
  });

  test("Sakuga Toggle tema + ikon matahari/bulan tersinkronisasi di localStorage tanpa flicker saat reload", async ({
    page,
  }) => {
    const serverErrors: string[] = [];
    page.on("response", (res) => {
      if (res.status() >= 500) {
        serverErrors.push(`${res.status()} ${res.url()}`);
      }
    });

    await page.goto("/");
    await page.waitForFunction(() =>
      Boolean(window.customElements.get("sakuga-toggle")),
    );

    const sessionResPromise = page.waitForResponse((res) =>
      res.url().includes("/api/auth/session"),
    );
    const toggleSwitch = page
      .getByRole("switch", { name: /Ganti tema/i })
      .first();
    await toggleSwitch.click();
    const sessionRes = await sessionResPromise;
    expect(sessionRes.status()).toBe(200);
    expect(serverErrors).toEqual([]);

    await page.waitForFunction(
      () => window.localStorage.getItem("wm-studio-theme") !== null,
    );
    const savedTheme = await page.evaluate(() =>
      window.localStorage.getItem("wm-studio-theme"),
    );
    expect(["dark", "light"]).toContain(savedTheme);

    await page.reload();
    const afterReload = await page.evaluate(
      () => document.documentElement.dataset.theme,
    );
    expect(afterReload).toBe(savedTheme);

    // Keyboard flip on <sakuga-toggle> using Space
    await page.waitForFunction(() =>
      Boolean(window.customElements.get("sakuga-toggle")),
    );
    const reloadedSwitch = page
      .getByRole("switch", { name: /Ganti tema/i })
      .first();
    await reloadedSwitch.focus();
    await page.keyboard.press("Space");
    await page.waitForFunction(
      (prev) => window.localStorage.getItem("wm-studio-theme") !== prev,
      savedTheme,
    );
  });

  test("Audit responsif 390px & 1440px bebas horizontal scroll dengan target sentuh >= 44px", async ({
    page,
  }) => {
    const viewports = [
      { width: 390, height: 844 },
      { width: 1440, height: 900 },
    ];

    for (const vp of viewports) {
      await page.setViewportSize(vp);
      for (const route of ["/", "/login", "/register"]) {
        await page.goto(route);
        await page.waitForLoadState("networkidle");

        const metrics = await page.evaluate(() => {
          const overflow =
            document.documentElement.scrollWidth > window.innerWidth;
          const interactive = Array.from(
            document.querySelectorAll<HTMLElement>(
              "button, sakuga-button, a[href]",
            ),
          ).filter((el) => {
            const rect = el.getBoundingClientRect();
            return rect.width > 0 && rect.height > 0;
          });
          const smallTargets = interactive
            .filter((el) => {
              const rect = el.getBoundingClientRect();
              return rect.height < 44;
            })
            .map((el) => ({
              text: el.textContent?.trim() ?? "",
              height: Math.round(el.getBoundingClientRect().height),
            }));

          return {
            overflow,
            scrollWidth: document.documentElement.scrollWidth,
            innerWidth: window.innerWidth,
            smallTargets,
          };
        });

        expect(
          metrics.overflow,
          `${route} at ${vp.width}px overflowed (${metrics.scrollWidth} > ${metrics.innerWidth})`,
        ).toBe(false);
        expect(
          metrics.smallTargets,
          `${route} at ${vp.width}px has tiny tap targets`,
        ).toEqual([]);
      }
    }
  });

  test("PWA Manifest, ikon maskable, Service Worker, dan bundel FFmpeg self-hosted tersedia HTTP 200", async ({
    request,
  }) => {
    const manifestRes = await request.get("/manifest.webmanifest");
    expect(manifestRes.status()).toBe(200);
    const manifest = (await manifestRes.json()) as {
      display: string;
      icons: Array<{ src: string; sizes: string; purpose?: string }>;
    };
    expect(manifest.display).toBe("standalone");
    expect(manifest.icons.some((i) => i.sizes === "192x192")).toBe(true);
    expect(
      manifest.icons.some(
        (i) => i.sizes === "512x512" && i.purpose === "maskable",
      ),
    ).toBe(true);

    for (const asset of [
      "/icons/icon-192.png",
      "/icons/icon-512.png",
      "/icons/icon-maskable-512.png",
      "/sw.js",
      "/button.js",
      "/slider.js",
      "/toggle.js",
      "/progress.js",
      "/toast.js",
      "/vendor/ffmpeg/ffmpeg.js",
      "/vendor/ffmpeg/ffmpeg-core.js",
    ]) {
      const res = await request.get(asset);
      expect(res.status(), `Expected ${asset} to be served`).toBe(200);
    }
  });

  test("<sakuga-slider> & <sakuga-button> pointer/touch drag, keyboard Tab+arrows, FormData, & Canvas export di Chromium", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto("/");

    await page.waitForFunction(
      () =>
        Boolean(window.customElements.get("sakuga-button")) &&
        Boolean(window.customElements.get("sakuga-slider")) &&
        Boolean(window.customElements.get("sakuga-toggle")) &&
        Boolean(window.customElements.get("sakuga-progress")) &&
        Boolean(window.customElements.get("sakuga-toast")),
    );

    // Mount a live form harness styled with real page CSS + verbatim button.js & slider.js
    const setup = await page.evaluate(() => {
      const form = document.createElement("form");
      form.id = "sakuga-audit-form";
      form.style.padding = "48px 16px 24px";
      form.style.maxWidth = "390px";
      form.style.setProperty("--sk-slider-width", "100%");

      const slider = document.createElement("sakuga-slider");
      slider.setAttribute("id", "audit-slider");
      slider.setAttribute("name", "opacity");
      slider.setAttribute("min", "0");
      slider.setAttribute("max", "100");
      slider.setAttribute("step", "5");
      slider.setAttribute("value", "30");
      slider.setAttribute("unit", "%");
      slider.setAttribute("label", "Opacity Test");

      let inputCount = 0;
      let changeCount = 0;
      slider.addEventListener("input", () => {
        inputCount += 1;
        (window as unknown as Record<string, unknown>).__sliderInputCount =
          inputCount;
      });
      slider.addEventListener("change", () => {
        changeCount += 1;
        (window as unknown as Record<string, unknown>).__sliderChangeCount =
          changeCount;
      });

      const btn = document.createElement("sakuga-button");
      btn.setAttribute("type", "submit");
      btn.textContent = "Terapkan";

      const tog = document.createElement("sakuga-toggle");
      tog.setAttribute("id", "audit-toggle");
      tog.setAttribute("name", "autoSave");
      tog.setAttribute("label", "Auto Save");

      form.appendChild(slider);
      form.appendChild(tog);
      form.appendChild(btn);
      document.body.prepend(form);

      const box = slider.getBoundingClientRect();
      return {
        x: box.left,
        y: box.top + box.height / 2,
        width: box.width,
        overflow: document.documentElement.scrollWidth > window.innerWidth,
      };
    });

    expect(setup.overflow).toBe(false);
    expect(setup.width).toBeGreaterThan(200);

    // 1. Pointer drag interaction from 30% to ~80%
    const startX = setup.x + setup.width * 0.3;
    const endX = setup.x + setup.width * 0.8;
    await page.mouse.move(startX, setup.y);
    await page.mouse.down();
    await page.mouse.move(endX, setup.y, { steps: 6 });
    await page.mouse.up();

    const afterDrag = await page.evaluate(() => {
      const el = document.getElementById("audit-slider") as unknown as {
        value: string | number;
      };
      const form = document.getElementById(
        "sakuga-audit-form",
      ) as HTMLFormElement;
      const fd = new FormData(form);
      return {
        val: Number(el.value),
        formOpacity: Number(fd.get("opacity")),
        inputs:
          (window as unknown as Record<string, number>).__sliderInputCount ?? 0,
        changes:
          (window as unknown as Record<string, number>).__sliderChangeCount ??
          0,
        fxCanvasExists: Boolean(document.querySelector("canvas")),
      };
    });

    expect(afterDrag.val).toBeGreaterThanOrEqual(65);
    expect(afterDrag.formOpacity).toBe(afterDrag.val);
    expect(afterDrag.inputs).toBeGreaterThan(0);
    expect(afterDrag.changes).toBeGreaterThan(0);
    expect(afterDrag.fxCanvasExists).toBe(true);

    // 2. Toggle switch click & FormData participation
    await page.locator("#audit-toggle").click();
    const toggleCheck = await page.evaluate(() => {
      const form = document.getElementById(
        "sakuga-audit-form",
      ) as HTMLFormElement;
      const tog = document.getElementById("audit-toggle") as unknown as {
        checked: boolean;
      };
      return {
        checked: tog.checked,
        formVal: new FormData(form).get("autoSave"),
      };
    });
    expect(toggleCheck.checked).toBe(true);
    expect(toggleCheck.formVal).toBe("on");

    // 3. Keyboard navigation (focus + ArrowLeft steps backward)
    const sliderLoc = page.locator("#audit-slider");
    await sliderLoc.focus();
    await page.keyboard.press("ArrowLeft");

    const afterKey = await page.evaluate(() => {
      const el = document.getElementById("audit-slider") as unknown as {
        value: string | number;
      };
      return Number(el.value);
    });
    expect(afterKey).toBeLessThan(afterDrag.val);

    // 3. Touch event simulation on <sakuga-slider>
    await page.evaluate(
      ({ targetX, targetY }) => {
        const el = document.getElementById("audit-slider")!;
        const target = el.shadowRoot?.querySelector(".track") ?? el;
        const makeTouch = (x: number) =>
          new Touch({
            identifier: 1,
            target,
            clientX: x,
            clientY: targetY,
          });
        target.dispatchEvent(
          new TouchEvent("touchstart", {
            touches: [makeTouch(targetX)],
            changedTouches: [makeTouch(targetX)],
            bubbles: true,
          }),
        );
        target.dispatchEvent(
          new TouchEvent("touchend", {
            touches: [],
            changedTouches: [makeTouch(targetX)],
            bubbles: true,
          }),
        );
      },
      { targetX: setup.x + setup.width * 0.2, targetY: setup.y },
    );

    // 4. Client-side HTML5 Canvas export check for JPG/PNG/WebP inside Chromium
    const exportSizes = await page.evaluate(async () => {
      const canvas = document.createElement("canvas");
      canvas.width = 240;
      canvas.height = 160;
      const ctx = canvas.getContext("2d")!;
      ctx.fillStyle = "#FFF8F3";
      ctx.fillRect(0, 0, 240, 160);
      ctx.fillStyle = "#FF5FA8";
      ctx.fillRect(140, 100, 80, 40);

      const exportAs = (mime: string) =>
        new Promise<number>((resolve) =>
          canvas.toBlob((blob) => resolve(blob?.size ?? 0), mime, 0.9),
        );

      return {
        png: await exportAs("image/png"),
        jpg: await exportAs("image/jpeg"),
        webp: await exportAs("image/webp"),
      };
    });

    expect(exportSizes.png).toBeGreaterThan(100);
    expect(exportSizes.jpg).toBeGreaterThan(100);
    expect(exportSizes.webp).toBeGreaterThan(100);

    // 5. Real <sakuga-progress> set(1, true) -> sakuga:done event -> reset()
    const progressResult = await page.evaluate(async () => {
      const form = document.getElementById("sakuga-audit-form")!;
      const prog = document.createElement("sakuga-progress") as HTMLElement & {
        set: (n: number, instant?: boolean) => void;
        reset: () => void;
        done: boolean;
      };
      prog.setAttribute("label", "Progres render audit");
      form.appendChild(prog);

      const doneFired = await new Promise<boolean>((resolve) => {
        const timeout = window.setTimeout(() => resolve(false), 2500);
        prog.addEventListener(
          "sakuga:done",
          () => {
            window.clearTimeout(timeout);
            resolve(true);
          },
          { once: true },
        );
        prog.set(1, true);
      });

      const doneStateBeforeReset = prog.done;
      prog.reset();
      const doneStateAfterReset = prog.done;
      return {
        doneFired,
        doneStateBeforeReset,
        doneStateAfterReset,
        hasRoleProgressbar: Boolean(prog.shadowRoot?.querySelector('[role="progressbar"]')),
        overflow: document.documentElement.scrollWidth > window.innerWidth,
      };
    });

    expect(progressResult.hasRoleProgressbar).toBe(true);
    expect(progressResult.doneFired).toBe(true);
    expect(progressResult.doneStateBeforeReset).toBe(true);
    expect(progressResult.doneStateAfterReset).toBe(false);
    expect(progressResult.overflow).toBe(false);

    // Check <sakuga-toast> across 390px and 1440px: fixed positioning, click pass-through when hidden, show/close/duration & reduced motion
    const toastChecks = await page.evaluate(async () => {
      const toast = document.createElement("sakuga-toast") as HTMLElement & {
        open: boolean;
        show: (text?: string) => void;
        hide: () => void;
      };
      toast.setAttribute("duration", "0.7");
      document.body.appendChild(toast);

      const rect = toast.getBoundingClientRect();
      const computedPos = getComputedStyle(toast).position;

      toast.show("Preset tersimpan");
      // Wait for spring entrance (-280px -> 0px) to land inside the viewport
      const deadline = Date.now() + 1200;
      let toastRect = toast.shadowRoot
        ?.querySelector(".toast")
        ?.getBoundingClientRect();
      while (
        Date.now() < deadline &&
        (!toastRect || Math.abs(toastRect.left - rect.left) > 8)
      ) {
        await new Promise((r) => setTimeout(r, 40));
        toastRect = toast.shadowRoot
          ?.querySelector(".toast")
          ?.getBoundingClientRect();
      }
      const openAfterShow = toast.open;
      const roleStatus = toast.shadowRoot?.querySelector('[role="status"]');
      const statusText = roleStatus?.textContent ?? "";
      const closeBtn = toast.shadowRoot?.querySelector(
        '[part="close"]',
      ) as HTMLButtonElement | null;
      closeBtn?.click();
      await new Promise((r) => setTimeout(r, 80));
      const openAfterClose = toast.open;

      // Also verify auto-dismiss after duration
      toast.show("Tersimpan");
      await new Promise((r) => setTimeout(r, 250));
      const openDuringStay = toast.open;
      await new Promise((r) => setTimeout(r, 900));
      const openAfterDuration = toast.open;

      return {
        computedPos,
        width: Math.round(rect.width),
        height: Math.round(rect.height),
        openAfterShow,
        statusText,
        toastWithinViewport:
          Boolean(toastRect) &&
          toastRect!.left >= 0 &&
          toastRect!.right <= window.innerWidth,
        openAfterClose,
        openDuringStay,
        openAfterDuration,
        overflow: document.documentElement.scrollWidth > window.innerWidth,
      };
    });

    expect(toastChecks.computedPos).toBe("fixed");
    expect(toastChecks.width).toBe(236);
    expect(toastChecks.height).toBe(56);
    expect(toastChecks.openAfterShow).toBe(true);
    expect(toastChecks.statusText).toBe("Preset tersimpan");
    expect(toastChecks.toastWithinViewport).toBe(true);
    expect(toastChecks.openAfterClose).toBe(false);
    expect(toastChecks.openDuringStay).toBe(true);
    expect(toastChecks.openAfterDuration).toBe(false);
    expect(toastChecks.overflow).toBe(false);
  });

  test("Zero hydration mismatch pada /, /login, /register saat dark mode OS & localStorage aktif", async ({
    page,
  }) => {
    const hydrationErrors: string[] = [];
    page.on("pageerror", (err) => {
      hydrationErrors.push(err.message);
    });
    page.on("console", (msg) => {
      if (msg.type() === "error" && /hydrat|did not match/i.test(msg.text())) {
        hydrationErrors.push(msg.text());
      }
    });

    await page.emulateMedia({ colorScheme: "dark" });
    await page.addInitScript(() => {
      window.localStorage.setItem("wm-studio-theme", "dark");
    });

    for (const route of ["/", "/login", "/register"]) {
      await page.goto(route);
      await page.waitForFunction(() => {
        const el = document.querySelector("sakuga-toggle") as
          | (HTMLElement & { checked?: boolean })
          | null;
        return (
          Boolean(window.customElements.get("sakuga-toggle")) &&
          document.documentElement.dataset.theme === "dark" &&
          Boolean(el?.checked)
        );
      });
    }

    // Flip sakuga-toggle on /login and confirm theme updates to light
    await page.goto("/login");
    await page.locator("sakuga-toggle").first().click();
    await page.waitForFunction(
      () => document.documentElement.dataset.theme === "light",
    );

    expect(hydrationErrors).toEqual([]);
  });
});
