"use client";

import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { SplitText } from "gsap/SplitText";
import Lenis from "lenis";
import { MotionConfig } from "framer-motion";
import { usePathname } from "next/navigation";
import { useEffect, useRef, type ReactNode } from "react";

let pluginsRegistered = false;

export function ensureGsapPluginsRegistered(): void {
  if (
    typeof window === "undefined" ||
    pluginsRegistered ||
    typeof window.matchMedia !== "function"
  ) {
    return;
  }
  gsap.registerPlugin(ScrollTrigger, SplitText);
  pluginsRegistered = true;
}

export interface SmoothScrollProviderProps {
  children: ReactNode;
}

/**
 * Global Lenis smooth scroll + GSAP ScrollTrigger ticker + Framer Motion reduced-motion provider.
 */
export function SmoothScrollProvider({ children }: SmoothScrollProviderProps) {
  const pathname = usePathname();
  const lenisRef = useRef<Lenis | null>(null);

  useEffect(() => {
    if (
      typeof window === "undefined" ||
      typeof window.matchMedia !== "function" ||
      /jsdom/i.test(window.navigator.userAgent)
    ) {
      return;
    }
    ensureGsapPluginsRegistered();

    const prefersReduced =
      window.matchMedia("(prefers-reduced-motion: reduce)")?.matches ?? false;
    if (prefersReduced) {
      return;
    }

    const lenis = new Lenis({
      duration: 1.05,
      easing: (t) => Math.min(1, 1.001 - Math.pow(2, -10 * t)),
      orientation: "vertical",
      smoothWheel: true,
    });
    lenisRef.current = lenis;

    const onScroll = () => {
      ScrollTrigger.update();
    };
    lenis.on("scroll", onScroll);

    const onTick = (timeSeconds: number) => {
      lenis.raf(timeSeconds * 1000);
    };
    gsap.ticker.add(onTick);
    gsap.ticker.lagSmoothing(0);

    return () => {
      lenis.off("scroll", onScroll);
      gsap.ticker.remove(onTick);
      lenis.destroy();
      lenisRef.current = null;
    };
  }, []);

  useEffect(() => {
    if (
      typeof window === "undefined" ||
      typeof window.matchMedia !== "function" ||
      /jsdom/i.test(window.navigator.userAgent)
    ) {
      return;
    }
    ensureGsapPluginsRegistered();

    if (lenisRef.current) {
      lenisRef.current.scrollTo(0, { immediate: true });
    }
    const rafId = window.requestAnimationFrame(() => {
      if (pluginsRegistered) {
        ScrollTrigger.refresh();
      }
    });

    return () => {
      window.cancelAnimationFrame(rafId);
    };
  }, [pathname]);

  return <MotionConfig reducedMotion="user">{children}</MotionConfig>;
}
