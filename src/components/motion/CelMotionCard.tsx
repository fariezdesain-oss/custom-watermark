"use client";

import { motion } from "framer-motion";
import type { CSSProperties, DragEventHandler, ReactNode } from "react";

export interface CelMotionCardProps {
  as?: "div" | "article" | "section" | "aside";
  variant?: "card" | "subtle" | "none";
  hoverStyle?: "lift" | "glow" | "none";
  immediate?: boolean;
  delay?: number;
  className?: string;
  style?: CSSProperties;
  id?: string;
  ariaLabel?: string;
  dataLenisPrevent?: boolean;
  onDragOver?: DragEventHandler<HTMLElement>;
  onDrop?: DragEventHandler<HTMLElement>;
  children: ReactNode;
}

const EASE_CEL: [number, number, number, number] = [0.22, 1, 0.36, 1];

/**
 * Framer Motion card wrapper supplying unified cel-shaded entrance and hover transitions.
 */
export function CelMotionCard({
  as = "div",
  variant = "card",
  hoverStyle = "lift",
  immediate = false,
  delay = 0,
  className = "",
  style,
  id,
  ariaLabel,
  dataLenisPrevent = false,
  onDragOver,
  onDrop,
  children,
}: CelMotionCardProps) {
  const surfaceClass =
    variant === "card"
      ? "cel-card"
      : variant === "subtle"
        ? "cel-card-subtle"
        : "";
  const combinedClass = `${surfaceClass} ${className}`.trim();

  const hoverTarget =
    hoverStyle === "lift"
      ? {
          y: -3,
          transition: { duration: 0.18, ease: EASE_CEL },
        }
      : hoverStyle === "glow"
        ? {
            scale: 1.004,
            transition: { duration: 0.18, ease: EASE_CEL },
          }
        : undefined;

  const isJsdomWithoutObserver =
    typeof IntersectionObserver === "undefined" &&
    typeof navigator !== "undefined" &&
    /jsdom/i.test(navigator.userAgent);

  const commonProps = {
    id,
    className: combinedClass,
    style,
    "aria-label": ariaLabel,
    "data-lenis-prevent": dataLenisPrevent ? true : undefined,
    onDragOver,
    onDrop,
    initial: { opacity: 0, y: 16, scale: 0.985 },
    ...(immediate || isJsdomWithoutObserver
      ? { animate: { opacity: 1, y: 0, scale: 1 } }
      : {
          whileInView: { opacity: 1, y: 0, scale: 1 },
          viewport: { once: true, amount: 0.08 },
        }),
    whileHover: hoverTarget,
    transition: { duration: 0.4, delay, ease: EASE_CEL },
  };

  if (as === "article") {
    return <motion.article {...commonProps}>{children}</motion.article>;
  }
  if (as === "section") {
    return <motion.section {...commonProps}>{children}</motion.section>;
  }
  if (as === "aside") {
    return <motion.aside {...commonProps}>{children}</motion.aside>;
  }
  return <motion.div {...commonProps}>{children}</motion.div>;
}
