"use client";

import { motion, useReducedMotion } from "framer-motion";
import { Pause, Play } from "lucide-react";
import { useEffect, useState } from "react";
import { CelMotionCard } from "@/components/motion/CelMotionCard";

interface MotionScene {
  mode: "Single" | "Tiling";
  positionLabel: string;
  sizePercent: number;
  opacityPercent: number;
  leftPercent: number;
  topPercent: number;
  scale: number;
  rotateDeg: number;
  tiling: boolean;
}

const DEFAULT_SCENE: MotionScene = {
  mode: "Single",
  positionLabel: "Kanan Bawah",
  sizePercent: 22,
  opacityPercent: 78,
  leftPercent: 68,
  topPercent: 77,
  scale: 1,
  rotateDeg: 0,
  tiling: false,
};

const MOTION_SCENES: MotionScene[] = [
  DEFAULT_SCENE,
  {
    mode: "Single",
    positionLabel: "Tengah",
    sizePercent: 38,
    opacityPercent: 95,
    leftPercent: 50,
    topPercent: 50,
    scale: 1.18,
    rotateDeg: 0,
    tiling: false,
  },
  {
    mode: "Single",
    positionLabel: "Kiri Atas",
    sizePercent: 28,
    opacityPercent: 86,
    leftPercent: 31,
    topPercent: 25,
    scale: 1.04,
    rotateDeg: -4,
    tiling: false,
  },
  {
    mode: "Tiling",
    positionLabel: "Pola Diagonal",
    sizePercent: 18,
    opacityPercent: 64,
    leftPercent: 50,
    topPercent: 50,
    scale: 0.92,
    rotateDeg: -16,
    tiling: true,
  },
];

const TILING_COORDS = [
  { x: 22, y: 24 },
  { x: 78, y: 24 },
  { x: 50, y: 50 },
  { x: 22, y: 76 },
  { x: 78, y: 76 },
];

/**
 * Endless choreographed motion-graphic hero preview showcasing Single, Scale,
 * Opacity, and Tiling watermark states with pause/reduced-motion accessibility.
 */
export function HeroMotionGraphCard() {
  const prefersReducedMotion = useReducedMotion();
  const [mounted, setMounted] = useState(false);
  const [isPaused, setIsPaused] = useState(false);
  const [sceneIndex, setSceneIndex] = useState(0);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setMounted(true);
  }, []);

  const isAnimating = mounted && !prefersReducedMotion && !isPaused;

  useEffect(() => {
    if (!isAnimating) return undefined;
    const timer = window.setInterval(() => {
      setSceneIndex((prev) => (prev + 1) % MOTION_SCENES.length);
    }, 2000);
    return () => {
      window.clearInterval(timer);
    };
  }, [isAnimating]);

  const activeScene: MotionScene =
    isAnimating || isPaused
      ? (MOTION_SCENES[sceneIndex] ?? DEFAULT_SCENE)
      : DEFAULT_SCENE;

  return (
    <CelMotionCard
      variant="none"
      immediate
      hoverStyle="lift"
      ariaLabel="Pratinjau antarmuka editor anime"
      className="overflow-hidden rounded-2xl border-[3px] border-[var(--vk-color-border)] bg-[var(--vk-color-surface)] text-[var(--vk-color-text)] shadow-[7px_8px_0_var(--sk-acc)]"
    >
      <div className="flex flex-wrap items-center justify-between gap-2 border-b-2 border-[var(--hero-panel-border)] bg-[var(--vk-color-surface-alt)] px-4 py-2.5 text-xs">
        <span className="cel-mono font-semibold text-[var(--hero-header-filename)]">
          ilustrasi-karakter.png (1920 x 1080)
        </span>
        <span className="cel-mono font-bold text-[var(--hero-header-accent)]">
          Mode {activeScene.mode} · 100% Lokal
        </span>
      </div>

      <div className="grid gap-4 p-4 sm:grid-cols-[1fr_188px]">
        <div
          className="relative flex min-h-[228px] items-center justify-center overflow-hidden rounded-xl border-2 border-[var(--hero-panel-border)] p-4"
          style={{
            backgroundColor: "var(--stage-checker-bg)",
            backgroundImage:
              "linear-gradient(45deg, var(--stage-checker-tile) 25%, transparent 25%), linear-gradient(-45deg, var(--stage-checker-tile) 25%, transparent 25%), linear-gradient(45deg, transparent 75%, var(--stage-checker-tile) 75%), linear-gradient(-45deg, transparent 75%, var(--stage-checker-tile) 75%)",
            backgroundSize: "20px 20px",
            backgroundPosition: "0 0, 0 10px, 10px -10px, -10px 0",
          }}
        >
          <motion.div
            animate={
              isAnimating
                ? { y: [0, -3, 0] }
                : { y: 0 }
            }
            transition={
              isAnimating
                ? { duration: 4, repeat: Infinity, ease: "easeInOut" }
                : { duration: 0.2 }
            }
            className="relative h-44 w-[86%] overflow-hidden rounded-lg border-2 border-[var(--hero-artwork-border)] shadow-[4px_4px_0_var(--sk-soft)]"
            style={{
              background:
                "linear-gradient(135deg, #8F8DF7 0%, #5A4FD8 48%, #FF5FA8 100%)",
            }}
          >
            {/* Endless sweeping studio sheen */}
            <motion.div
              aria-hidden="true"
              animate={
                isAnimating
                  ? { x: ["-130%", "230%"] }
                  : { x: "-130%" }
              }
              transition={
                isAnimating
                  ? { duration: 3.6, repeat: Infinity, repeatDelay: 0.8, ease: "easeInOut" }
                  : { duration: 0.1 }
              }
              className="pointer-events-none absolute inset-y-0 w-1/2 -skew-x-12 bg-gradient-to-r from-transparent via-white/25 to-transparent"
            />

            {/* Subtle alignment guide crosshairs pulsing in center */}
            <motion.div
              aria-hidden="true"
              animate={{
                opacity: activeScene.positionLabel === "Tengah" ? 0.55 : 0.14,
              }}
              transition={{ duration: 0.45 }}
              className="pointer-events-none absolute inset-0"
            >
              <div className="absolute top-0 bottom-0 left-1/2 w-px border-l border-dashed border-white/60" />
              <div className="absolute right-0 left-0 top-1/2 h-px border-t border-dashed border-white/60" />
            </motion.div>

            {/* Tiling diagonal ghost watermarks */}
            {TILING_COORDS.map((coord, idx) => (
              <motion.div
                key={`${coord.x}-${coord.y}`}
                initial={false}
                animate={{
                  opacity: activeScene.tiling ? 0.62 : 0,
                  scale: activeScene.tiling ? 0.78 : 0.5,
                  x: activeScene.tiling ? (idx % 2 === 0 ? [0, 4, 0] : [0, -4, 0]) : 0,
                }}
                transition={{
                  opacity: { duration: 0.35 },
                  scale: { duration: 0.4 },
                  x: isAnimating
                    ? { duration: 2.2, repeat: Infinity, ease: "easeInOut" }
                    : { duration: 0.2 },
                }}
                style={{
                  left: `${coord.x}%`,
                  top: `${coord.y}%`,
                  fontFamily: "var(--vk-font-display)",
                }}
                className="pointer-events-none absolute -translate-x-1/2 -translate-y-1/2 -rotate-16 rounded-md border border-dashed border-[#FEF08A]/75 bg-[#1D1A4A]/70 px-2 py-0.5 text-[10px] font-extrabold tracking-wider whitespace-nowrap text-white"
              >
                Watermark
              </motion.div>
            ))}

            {/* Primary Single-mode moving Watermark badge */}
            <motion.div
              initial={false}
              animate={{
                left: `${activeScene.leftPercent}%`,
                top: `${activeScene.topPercent}%`,
                scale: activeScene.scale,
                rotate: activeScene.rotateDeg,
                opacity: activeScene.tiling
                  ? 0
                  : activeScene.opacityPercent / 100,
              }}
              transition={{
                type: "spring",
                stiffness: 170,
                damping: 20,
                mass: 0.9,
              }}
              style={{ fontFamily: "var(--vk-font-display)" }}
              className="absolute -translate-x-1/2 -translate-y-1/2 rounded-lg border-2 border-dashed border-[#FEF08A] bg-[#1D1A4A]/90 px-3 py-1.5 text-xs font-extrabold tracking-wider whitespace-nowrap text-white shadow-[2px_3px_0_rgba(18,16,48,0.65)]"
            >
              {/* Animated corner anchor handles */}
              <motion.span
                aria-hidden="true"
                animate={
                  isAnimating
                    ? { scale: [1, 1.35, 1] }
                    : { scale: 1 }
                }
                transition={
                  isAnimating
                    ? { duration: 1.4, repeat: Infinity, ease: "easeInOut" }
                    : { duration: 0.2 }
                }
                className="absolute -top-1 -left-1 h-2 w-2 rounded-full bg-[#FEF08A]"
              />
              <motion.span
                aria-hidden="true"
                animate={
                  isAnimating
                    ? { scale: [1, 1.35, 1] }
                    : { scale: 1 }
                }
                transition={
                  isAnimating
                    ? { duration: 1.4, delay: 0.7, repeat: Infinity, ease: "easeInOut" }
                    : { duration: 0.2 }
                }
                className="absolute -right-1 -bottom-1 h-2 w-2 rounded-full bg-[#FF5FA8]"
              />
              Watermark
            </motion.div>
          </motion.div>
        </div>

        <div className="flex flex-col gap-3 rounded-xl border-2 border-[var(--hero-panel-border)] bg-[var(--vk-color-surface-alt)] p-3 text-xs">
          <div className="flex items-center justify-between border-b border-[var(--hero-panel-border)] pb-2">
            <span className="text-[var(--vk-color-muted)]">Mode</span>
            <motion.strong
              key={activeScene.mode}
              initial={false}
              animate={{ opacity: 1, y: 0 }}
              className="cel-mono text-[var(--vk-color-text)]"
            >
              {activeScene.mode}
            </motion.strong>
          </div>
          <div className="flex items-center justify-between border-b border-[var(--hero-panel-border)] pb-2">
            <span className="text-[var(--vk-color-muted)]">Posisi</span>
            <motion.strong
              key={activeScene.positionLabel}
              initial={false}
              animate={{ opacity: 1, y: 0 }}
              className="cel-mono text-[var(--vk-color-text)]"
            >
              {activeScene.positionLabel}
            </motion.strong>
          </div>
          <div>
            <div className="flex justify-between font-medium text-[var(--vk-color-text)]">
              <span>Ukuran</span>
              <span className="cel-mono">{activeScene.sizePercent}%</span>
            </div>
            <div className="mt-1.5 h-2 overflow-hidden rounded-full bg-[var(--sk-track)]">
              <motion.div
                initial={false}
                animate={{ width: `${activeScene.sizePercent}%` }}
                transition={{ type: "spring", stiffness: 160, damping: 22 }}
                className="h-full rounded-full bg-[var(--vk-color-primary)]"
              />
            </div>
          </div>
          <div>
            <div className="flex justify-between font-medium text-[var(--vk-color-text)]">
              <span>Opacity</span>
              <span className="cel-mono">{activeScene.opacityPercent}%</span>
            </div>
            <div className="mt-1.5 h-2 overflow-hidden rounded-full bg-[var(--sk-track)]">
              <motion.div
                initial={false}
                animate={{ width: `${activeScene.opacityPercent}%` }}
                transition={{ type: "spring", stiffness: 160, damping: 22 }}
                className="h-full rounded-full bg-[var(--vk-color-primary)]"
              />
            </div>
          </div>
          <div className="flex items-center justify-between pt-1">
            <span className="text-[var(--vk-color-muted)]">Format</span>
            <strong className="cel-mono text-[var(--vk-color-text)]">
              PNG / MP4
            </strong>
          </div>
          <div className="border-t border-[var(--hero-panel-border)] pt-2">
            <button
              type="button"
              onClick={() => setIsPaused((prev) => !prev)}
              aria-label={
                isPaused ? "Putar animasi pratinjau" : "Jeda animasi pratinjau"
              }
              aria-pressed={isPaused}
              className="flex min-h-12 w-full items-center justify-between rounded-lg border-2 border-[var(--hero-panel-border)] bg-[var(--vk-color-surface)] px-2.5 text-[11px] font-bold text-[var(--vk-color-text)] transition-colors hover:border-[var(--vk-color-primary)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--vk-color-primary)]"
            >
              <span className="text-[var(--vk-color-muted)]">Pratinjau</span>
              <span className="cel-mono inline-flex items-center gap-1.5 text-[var(--hero-header-accent)]">
                {isPaused ? (
                  <>
                    <Play className="h-3.5 w-3.5" aria-hidden="true" />
                    Putar
                  </>
                ) : (
                  <>
                    <Pause className="h-3.5 w-3.5" aria-hidden="true" />
                    Jeda
                  </>
                )}
              </span>
            </button>
          </div>
        </div>
      </div>
    </CelMotionCard>
  );
}
