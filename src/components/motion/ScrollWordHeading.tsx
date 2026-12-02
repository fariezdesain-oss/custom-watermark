"use client";

import { useGSAP } from "@gsap/react";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { SplitText } from "gsap/SplitText";
import { useRef, type CSSProperties, type ReactNode } from "react";
import { ensureGsapPluginsRegistered } from "./SmoothScrollProvider";

export interface ScrollWordHeadingProps {
  as?: "h1" | "h2" | "h3" | "h4";
  children: ReactNode;
  className?: string;
  style?: CSSProperties;
  id?: string;
  stagger?: number;
  delay?: number;
}

/**
 * Hydration-safe GSAP SplitText + ScrollTrigger heading that reveals word-by-word on scroll.
 */
export function ScrollWordHeading({
  as = "h2",
  children,
  className = "",
  style,
  id,
  stagger = 0.045,
  delay = 0,
}: ScrollWordHeadingProps) {
  const headingRef = useRef<HTMLHeadingElement | null>(null);

  useGSAP(
    () => {
      const el = headingRef.current;
      if (!el || typeof window === "undefined") return;

      const prefersReduced =
        window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches ??
        false;
      if (prefersReduced || /jsdom/i.test(window.navigator.userAgent)) {
        return;
      }

      ensureGsapPluginsRegistered();

      const split = SplitText.create(el, {
        type: "words",
        wordsClass: "gsap-word",
      });

      if (!split.words.length) {
        return;
      }

      gsap.set(split.words, { opacity: 0, y: 18 });

      const tween = gsap.to(split.words, {
        opacity: 1,
        y: 0,
        duration: 0.55,
        stagger,
        delay,
        ease: "power3.out",
        clearProps: "transform",
        scrollTrigger: {
          trigger: el,
          start: "top 94%",
          once: true,
        },
      });

      let cancelled = false;
      if (document.fonts?.ready) {
        document.fonts.ready
          .then(() => {
            if (!cancelled) {
              ScrollTrigger.refresh();
            }
          })
          .catch(() => undefined);
      }

      return () => {
        cancelled = true;
        tween.scrollTrigger?.kill();
        tween.kill();
        split.revert();
      };
    },
    { scope: headingRef, dependencies: [stagger, delay] },
  );

  const Tag = as;

  return (
    <Tag ref={headingRef} id={id} className={className} style={style}>
      {children}
    </Tag>
  );
}
