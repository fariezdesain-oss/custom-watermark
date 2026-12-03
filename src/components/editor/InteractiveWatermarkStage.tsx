"use client";

import { RotateCcw, ZoomIn, ZoomOut, ImagePlus } from "lucide-react";
import { ScrollWordHeading } from "@/components/motion/ScrollWordHeading";
import {
  useMemo,
  useRef,
  useState,
  type KeyboardEvent as ReactKeyboardEvent,
  type PointerEvent as ReactPointerEvent,
  type RefObject,
} from "react";
import {
  DEFAULT_WATERMARK_CONFIG,
  type WatermarkConfig,
} from "@/core/domain/watermark-config";
import {
  computePlacements,
  computeResizeScalePercent,
  pointerDeltaToNormalizedPos,
} from "@/core/watermark/layout-engine";

export interface StageMediaSource {
  kind: "image" | "video";
  url: string;
  width: number;
  height: number;
  filename: string;
  sizeLabel?: string;
}

export interface StageWatermarkAsset {
  url: string;
  width: number;
  height: number;
  name?: string;
}

export interface InteractiveWatermarkStageProps {
  media: StageMediaSource | null;
  watermark: StageWatermarkAsset | null;
  config: WatermarkConfig;
  zoomPercent: number;
  onZoomChange: (zoom: number) => void;
  onConfigInput: (next: WatermarkConfig) => void;
  onConfigCommit?: (next: WatermarkConfig) => void;
  videoRef?: RefObject<HTMLVideoElement | null>;
  emptyTitle?: string;
  emptyDescription?: string;
  onPickMediaClick?: () => void;
}

type DragSession =
  | {
      type: "move";
      startRect: DOMRect;
      offsetX: number;
      offsetY: number;
      latestConfig: WatermarkConfig;
    }
  | {
      type: "resize";
      startRect: DOMRect;
      centerPx: { x: number; y: number };
      latestConfig: WatermarkConfig;
    };

/**
 * Interactive preview stage shared between Image Editor (`/editor`) and Video Editor (`/editor/video`).
 * Computes exact placements via `WatermarkLayoutEngine` and supports touch/mouse drag & corner resize.
 */
export function InteractiveWatermarkStage({
  media,
  watermark,
  config,
  zoomPercent,
  onZoomChange,
  onConfigInput,
  onConfigCommit,
  videoRef,
  emptyTitle = "Belum ada media dipilih",
  emptyDescription = "Pilih gambar JPG, PNG, atau WebP hingga 100 MB untuk memulai pratinjau kanvas.",
  onPickMediaClick,
}: InteractiveWatermarkStageProps) {
  const mediaBoxRef = useRef<HTMLDivElement | null>(null);
  const dragRef = useRef<DragSession | null>(null);
  const [isDragging, setIsDragging] = useState(false);

  const placements = useMemo(() => {
    if (!media || !watermark) return [];
    return computePlacements(
      { width: media.width, height: media.height },
      { width: watermark.width, height: watermark.height },
      config,
    );
  }, [media, watermark, config]);

  const startMove = (
    event: ReactPointerEvent<HTMLDivElement>,
    centerXPercent: number,
    centerYPercent: number,
  ) => {
    if (config.mode !== "single" || !mediaBoxRef.current) return;
    event.preventDefault();
    event.stopPropagation();

    const rect = mediaBoxRef.current.getBoundingClientRect();
    const centerPxX = rect.left + (centerXPercent / 100) * rect.width;
    const centerPxY = rect.top + (centerYPercent / 100) * rect.height;

    dragRef.current = {
      type: "move",
      startRect: rect,
      offsetX: event.clientX - centerPxX,
      offsetY: event.clientY - centerPxY,
      latestConfig: config,
    };
    setIsDragging(true);
    event.currentTarget.setPointerCapture(event.pointerId);
  };

  const startResize = (
    event: ReactPointerEvent<HTMLButtonElement>,
    centerXPercent: number,
    centerYPercent: number,
  ) => {
    if (config.mode !== "single" || !mediaBoxRef.current) return;
    event.preventDefault();
    event.stopPropagation();

    const rect = mediaBoxRef.current.getBoundingClientRect();
    dragRef.current = {
      type: "resize",
      startRect: rect,
      centerPx: {
        x: rect.left + (centerXPercent / 100) * rect.width,
        y: rect.top + (centerYPercent / 100) * rect.height,
      },
      latestConfig: config,
    };
    setIsDragging(true);
    event.currentTarget.setPointerCapture(event.pointerId);
  };

  const handlePointerMove = (event: ReactPointerEvent<HTMLElement>) => {
    const active = dragRef.current;
    if (!active) return;

    if (active.type === "move") {
      const normalized = pointerDeltaToNormalizedPos(active.startRect, {
        x: event.clientX - active.offsetX,
        y: event.clientY - active.offsetY,
      });
      const next: WatermarkConfig = {
        ...active.latestConfig,
        positionPreset: "custom",
        xRatio: Number(normalized.xRatio.toFixed(4)),
        yRatio: Number(normalized.yRatio.toFixed(4)),
      };
      active.latestConfig = next;
      onConfigInput(next);
      return;
    }

    const nextScale = computeResizeScalePercent(
      active.startRect,
      active.centerPx,
      { x: event.clientX, y: event.clientY },
    );
    const next: WatermarkConfig = {
      ...active.latestConfig,
      scalePercent: nextScale,
    };
    active.latestConfig = next;
    onConfigInput(next);
  };

  const handlePointerUp = () => {
    const active = dragRef.current;
    if (!active) return;
    dragRef.current = null;
    setIsDragging(false);
    onConfigCommit?.(active.latestConfig);
  };

  const handleKeyNudge = (event: ReactKeyboardEvent<HTMLDivElement>) => {
    if (config.mode !== "single") return;
    const step = event.shiftKey ? 0.05 : 0.015;
    let dx = 0;
    let dy = 0;
    if (event.key === "ArrowLeft") dx = -step;
    else if (event.key === "ArrowRight") dx = step;
    else if (event.key === "ArrowUp") dy = -step;
    else if (event.key === "ArrowDown") dy = step;
    else return;

    event.preventDefault();
    const basePlacement = placements[0];
    const curXRatio =
      config.positionPreset === "custom"
        ? config.xRatio
        : basePlacement && media
          ? basePlacement.centerX / media.width
          : config.xRatio;
    const curYRatio =
      config.positionPreset === "custom"
        ? config.yRatio
        : basePlacement && media
          ? basePlacement.centerY / media.height
          : config.yRatio;

    const next: WatermarkConfig = {
      ...config,
      positionPreset: "custom",
      xRatio: Number(Math.min(1, Math.max(0, curXRatio + dx)).toFixed(4)),
      yRatio: Number(Math.min(1, Math.max(0, curYRatio + dy)).toFixed(4)),
    };
    onConfigInput(next);
    onConfigCommit?.(next);
  };

  const resetPosition = () => {
    const next: WatermarkConfig = {
      ...config,
      positionPreset: DEFAULT_WATERMARK_CONFIG.positionPreset,
      xRatio: DEFAULT_WATERMARK_CONFIG.xRatio,
      yRatio: DEFAULT_WATERMARK_CONFIG.yRatio,
      rotationDeg: DEFAULT_WATERMARK_CONFIG.rotationDeg,
    };
    onConfigInput(next);
    onConfigCommit?.(next);
  };

  return (
    <section
      aria-label="Kanvas pratinjau interaktif"
      className="grid gap-3"
    >
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border-2 border-[var(--vk-color-border)] bg-[var(--vk-color-surface)] px-4 py-2.5 shadow-[5px_6px_0_var(--sk-soft)]">
        <div className="flex flex-wrap items-center gap-2.5">
          <span className="cel-badge">
            Mode: {config.mode === "single" ? "Single" : "Tiling"}
          </span>
          {media ? (
            <span className="cel-mono text-xs font-semibold text-[var(--vk-color-muted)]">
              {media.filename} · {media.width} x {media.height} px
              {media.sizeLabel ? ` · ${media.sizeLabel}` : ""}
            </span>
          ) : (
            <span className="text-xs font-medium text-[var(--vk-color-muted)]">
              Menunggu media lokal dari perangkat
            </span>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => onZoomChange(Math.max(50, zoomPercent - 15))}
            aria-label="Perkecil pratinjau"
            className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-xl border-2 border-[var(--vk-color-border)] bg-[var(--vk-color-surface-alt)] text-[var(--vk-color-text)]"
          >
            <ZoomOut className="h-4 w-4" aria-hidden="true" />
          </button>
          <span className="cel-mono min-w-12 text-center text-xs font-bold">
            {zoomPercent}%
          </span>
          <button
            type="button"
            onClick={() => onZoomChange(Math.min(180, zoomPercent + 15))}
            aria-label="Perbesar pratinjau"
            className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-xl border-2 border-[var(--vk-color-border)] bg-[var(--vk-color-surface-alt)] text-[var(--vk-color-text)]"
          >
            <ZoomIn className="h-4 w-4" aria-hidden="true" />
          </button>
          <button
            type="button"
            onClick={resetPosition}
            className="inline-flex min-h-11 items-center gap-1.5 rounded-xl border-2 border-[var(--vk-color-border)] bg-[var(--vk-color-surface)] px-3 text-xs font-bold text-[var(--vk-color-text)]"
          >
            <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Reset Posisi</span>
          </button>
        </div>
      </div>

      <div
        data-lenis-prevent
        className="relative flex min-h-[280px] items-center justify-center overflow-auto rounded-2xl border-[3px] border-[#1D1A4A] p-3 shadow-[7px_8px_0_#FF5FA8] sm:min-h-[360px] sm:p-5"
        style={{
          backgroundColor: "#1D1A4A",
          backgroundImage:
            "linear-gradient(45deg, #27235E 25%, transparent 25%), linear-gradient(-45deg, #27235E 25%, transparent 25%), linear-gradient(45deg, transparent 75%, #27235E 75%), linear-gradient(-45deg, transparent 75%, #27235E 75%)",
          backgroundSize: "24px 24px",
          backgroundPosition: "0 0, 0 12px, 12px -12px, -12px 0",
        }}
      >
        {!media ? (
          <div
            data-state="empty"
            className="flex max-w-md flex-col items-center gap-3 rounded-2xl border-2 border-[#8F8DF7] bg-[#262259] p-6 text-center text-[#FFF8F3]"
          >
            <span className="inline-flex h-12 w-12 items-center justify-center rounded-xl border-2 border-[#FF5FA8] bg-[#1D1A4A] text-[#FF5FA8]">
              <ImagePlus className="h-6 w-6" aria-hidden="true" />
            </span>
            <ScrollWordHeading
              as="h2"
              className="text-base font-extrabold text-white"
            >
              {emptyTitle}
            </ScrollWordHeading>
            <p className="text-sm text-[#C9C3E6]">{emptyDescription}</p>
            {onPickMediaClick ? (
              <button
                type="button"
                onClick={onPickMediaClick}
                className="mt-1 inline-flex min-h-11 items-center rounded-xl border-2 border-white bg-[#FF5FA8] px-4 text-sm font-extrabold text-[#1D1A4A]"
              >
                Pilih Media dari Perangkat
              </button>
            ) : null}
          </div>
        ) : (
          <div
            ref={mediaBoxRef}
            className="relative select-none overflow-hidden rounded-lg border-2 border-white bg-black shadow-[4px_4px_0_#121030]"
            style={{
              width: `min(${Math.min(100, zoomPercent)}%, calc(${
                media.kind === "video"
                  ? "clamp(250px, 46vh, 380px)"
                  : "clamp(260px, 52vh, 440px)"
              } * ${(
                (media.height > 0 ? media.width / media.height : 16 / 9) *
                Math.min(1, zoomPercent / 100)
              ).toFixed(4)}))`,
              maxWidth: "100%",
              aspectRatio: `${media.width} / ${media.height}`,
              transform: zoomPercent > 100 ? `scale(${zoomPercent / 100})` : undefined,
              transformOrigin: "center center",
            }}
          >
            {media.kind === "image" ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={media.url}
                alt={`Pratinjau ${media.filename}`}
                width={media.width}
                height={media.height}
                draggable={false}
                className="h-full w-full object-contain pointer-events-none"
              />
            ) : (
              <video
                ref={videoRef}
                src={media.url}
                controls
                playsInline
                className="h-full w-full object-contain"
              />
            )}

            {watermark ? (
              <div
                aria-hidden={config.mode === "tiling"}
                className="pointer-events-none absolute inset-0 overflow-hidden"
              >
                {placements.map((p, idx) => {
                  const leftPct = (p.centerX / media.width) * 100;
                  const topPct = (p.centerY / media.height) * 100;
                  const widthPct = (p.width / media.width) * 100;
                  const heightPct = (p.height / media.height) * 100;
                  const isInteractiveSingle = config.mode === "single" && idx === 0;

                  return (
                    <div
                      key={`${idx}-${leftPct.toFixed(1)}`}
                      role={isInteractiveSingle ? "application" : undefined}
                      tabIndex={isInteractiveSingle ? 0 : undefined}
                      aria-label={
                        isInteractiveSingle
                          ? "Watermark interaktif: geser atau pakai tombol panah untuk memindah posisi"
                          : undefined
                      }
                      onPointerDown={
                        isInteractiveSingle
                          ? (e) => startMove(e, leftPct, topPct)
                          : undefined
                      }
                      onPointerMove={
                        isInteractiveSingle ? handlePointerMove : undefined
                      }
                      onPointerUp={
                        isInteractiveSingle ? handlePointerUp : undefined
                      }
                      onKeyDown={
                        isInteractiveSingle ? handleKeyNudge : undefined
                      }
                      className={
                        isInteractiveSingle
                          ? `pointer-events-auto absolute touch-none rounded border-2 border-dashed border-[#FEF08A] bg-transparent ${
                              isDragging ? "cursor-grabbing" : "cursor-grab"
                            }`
                          : "pointer-events-none absolute"
                      }
                      style={{
                        left: `${leftPct}%`,
                        top: `${topPct}%`,
                        width: `${widthPct}%`,
                        height: `${heightPct}%`,
                        transform: `translate(-50%, -50%) rotate(${config.rotationDeg}deg)`,
                      }}
                    >
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={watermark.url}
                        alt={watermark.name ?? "Watermark"}
                        width={watermark.width}
                        height={watermark.height}
                        draggable={false}
                        className="h-full w-full object-contain pointer-events-none"
                        style={{ opacity: p.alpha }}
                      />

                      {isInteractiveSingle ? (
                        <>
                          <button
                            type="button"
                            aria-label="Ubah ukuran watermark dari sudut kanan bawah"
                            onPointerDown={(e) => startResize(e, leftPct, topPct)}
                            onPointerMove={handlePointerMove}
                            onPointerUp={handlePointerUp}
                            className="absolute -right-2 -bottom-2 h-5 w-5 cursor-nwse-resize touch-none rounded-sm border-2 border-[#1D1A4A] bg-[#FEF08A]"
                          />
                          <button
                            type="button"
                            aria-label="Ubah ukuran watermark dari sudut kiri atas"
                            onPointerDown={(e) => startResize(e, leftPct, topPct)}
                            onPointerMove={handlePointerMove}
                            onPointerUp={handlePointerUp}
                            className="absolute -top-2 -left-2 h-5 w-5 cursor-nwse-resize touch-none rounded-sm border-2 border-[#1D1A4A] bg-[#FEF08A]"
                          />
                        </>
                      ) : null}
                    </div>
                  );
                })}
              </div>
            ) : null}
          </div>
        )}
      </div>
    </section>
  );
}
