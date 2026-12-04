"use client";

import {
  ImagePlus,
  Pin,
  PinOff,
  RotateCcw,
  ZoomIn,
  ZoomOut,
} from "lucide-react";
import {
  useEffect,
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
  buildAntiAiSeed,
  perturbPlacementsForAntiAi,
} from "@/core/watermark/anti-ai-engine";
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
  defaultPositionConfig?: Pick<
    WatermarkConfig,
    "positionPreset" | "xRatio" | "yRatio" | "rotationDeg"
  >;
  zoomPercent: number;
  onZoomChange: (zoom: number) => void;
  onConfigInput: (next: WatermarkConfig) => void;
  onConfigCommit?: (next: WatermarkConfig) => void;
  videoRef?: RefObject<HTMLVideoElement | null>;
  emptyTitle?: string;
  emptyDescription?: string;
  onPickMediaClick?: () => void;
  stickyFollow?: boolean;
  onStickyFollowChange?: (next: boolean) => void;
}

type DragSession =
  | {
      type: "move";
      pointerId: number;
      startRect: DOMRect;
      offsetX: number;
      offsetY: number;
      latestConfig: WatermarkConfig;
    }
  | {
      type: "resize";
      pointerId: number;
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
  defaultPositionConfig,
  zoomPercent,
  onZoomChange,
  onConfigInput,
  onConfigCommit,
  videoRef,
  emptyTitle = "Belum ada media dipilih",
  emptyDescription = "Pilih gambar JPG, PNG, atau WebP hingga 100 MB untuk memulai pratinjau kanvas.",
  onPickMediaClick,
  stickyFollow,
  onStickyFollowChange,
}: InteractiveWatermarkStageProps) {
  const mediaBoxRef = useRef<HTMLDivElement | null>(null);
  const sentinelRef = useRef<HTMLDivElement | null>(null);
  const dragRef = useRef<DragSession | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [internalStickyFollow, setInternalStickyFollow] = useState(true);
  const [isMobileStuck, setIsMobileStuck] = useState(false);

  const isStickyFollow = stickyFollow ?? internalStickyFollow;
  const toggleStickyFollow = () => {
    const next = !isStickyFollow;
    if (onStickyFollowChange) {
      onStickyFollowChange(next);
    } else {
      setInternalStickyFollow(next);
    }
  };

  useEffect(() => {
    const sentinel = sentinelRef.current;
    if (
      !sentinel ||
      !isStickyFollow ||
      typeof IntersectionObserver !== "function"
    ) {
      return;
    }

    const observer = new IntersectionObserver(
      (entries) => {
        const entry = entries[0];
        if (!entry) return;
        const isDesktop =
          typeof window !== "undefined" &&
          typeof window.matchMedia === "function" &&
          window.matchMedia("(min-width: 1024px)").matches;
        if (isDesktop) {
          setIsMobileStuck(false);
          return;
        }
        setIsMobileStuck(
          !entry.isIntersecting && entry.boundingClientRect.top < 80,
        );
      },
      {
        threshold: [0, 1],
        rootMargin: "-76px 0px 0px 0px",
      },
    );

    observer.observe(sentinel);
    return () => observer.disconnect();
  }, [isStickyFollow]);

  const isMobileCompactStuck = isStickyFollow && isMobileStuck;

  const basePlacements = useMemo(() => {
    if (!media || !watermark) return [];
    return computePlacements(
      { width: media.width, height: media.height },
      { width: watermark.width, height: watermark.height },
      config,
    );
  }, [media, watermark, config]);

  const placements = useMemo(() => {
    if (!media || basePlacements.length === 0) return basePlacements;
    const seed = buildAntiAiSeed(config, media.width, media.height);
    return perturbPlacementsForAntiAi(basePlacements, config, seed);
  }, [basePlacements, config, media]);

  const startMove = (
    event: ReactPointerEvent<HTMLDivElement>,
    centerXPercent: number,
    centerYPercent: number,
  ) => {
    if (config.mode !== "single" || !mediaBoxRef.current) return;
    if (event.pointerType === "mouse" && event.button !== 0) return;
    event.preventDefault();
    event.stopPropagation();

    const rect = mediaBoxRef.current.getBoundingClientRect();
    const centerPxX = rect.left + (centerXPercent / 100) * rect.width;
    const centerPxY = rect.top + (centerYPercent / 100) * rect.height;

    dragRef.current = {
      type: "move",
      pointerId: event.pointerId,
      startRect: rect,
      offsetX: event.clientX - centerPxX,
      offsetY: event.clientY - centerPxY,
      latestConfig: config,
    };
    setIsDragging(true);
    event.currentTarget.setPointerCapture?.(event.pointerId);
  };

  const startResize = (
    event: ReactPointerEvent<HTMLButtonElement>,
    centerXPercent: number,
    centerYPercent: number,
  ) => {
    if (config.mode !== "single" || !mediaBoxRef.current) return;
    if (event.pointerType === "mouse" && event.button !== 0) return;
    event.preventDefault();
    event.stopPropagation();

    const rect = mediaBoxRef.current.getBoundingClientRect();
    dragRef.current = {
      type: "resize",
      pointerId: event.pointerId,
      startRect: rect,
      centerPx: {
        x: rect.left + (centerXPercent / 100) * rect.width,
        y: rect.top + (centerYPercent / 100) * rect.height,
      },
      latestConfig: config,
    };
    setIsDragging(true);
    event.currentTarget.setPointerCapture?.(event.pointerId);
  };

  const handlePointerMove = (event: ReactPointerEvent<HTMLElement>) => {
    const active = dragRef.current;
    if (!active || active.pointerId !== event.pointerId) return;

    const liveRect = mediaBoxRef.current?.getBoundingClientRect() ?? active.startRect;

    if (active.type === "move") {
      const normalized = pointerDeltaToNormalizedPos(liveRect, {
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

    let centerPx = active.centerPx;
    if (media && watermark) {
      const nextPlacement = computePlacements(
        { width: media.width, height: media.height },
        { width: watermark.width, height: watermark.height },
        active.latestConfig,
      )[0];
      if (nextPlacement) {
        centerPx = {
          x: liveRect.left + (nextPlacement.centerX / Math.max(1, media.width)) * liveRect.width,
          y: liveRect.top + (nextPlacement.centerY / Math.max(1, media.height)) * liveRect.height,
        };
      }
    }

    const nextScale = computeResizeScalePercent(
      liveRect,
      centerPx,
      { x: event.clientX, y: event.clientY },
      {
        rotationDeg: active.latestConfig.rotationDeg,
        watermarkAspectRatio: watermark
          ? watermark.height / Math.max(1, watermark.width)
          : undefined,
      },
    );
    const next: WatermarkConfig = {
      ...active.latestConfig,
      scalePercent: nextScale,
    };
    active.latestConfig = next;
    onConfigInput(next);
  };

  const handlePointerUp = (event?: ReactPointerEvent<HTMLElement>) => {
    const active = dragRef.current;
    if (!active) return;
    if (event && event.pointerId !== active.pointerId) return;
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
    const basePlacement = basePlacements[0];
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
    const resetTarget = defaultPositionConfig ?? DEFAULT_WATERMARK_CONFIG;
    const next: WatermarkConfig = {
      ...config,
      positionPreset: resetTarget.positionPreset,
      xRatio: resetTarget.xRatio,
      yRatio: resetTarget.yRatio,
      rotationDeg: resetTarget.rotationDeg,
    };
    onConfigInput(next);
    onConfigCommit?.(next);
  };

  return (
    <>
      <div
        ref={sentinelRef}
        aria-hidden="true"
        className="pointer-events-none -mb-4 h-px w-full opacity-0 lg:hidden"
      />
      <section
        aria-label="Kanvas pratinjau interaktif"
        data-sticky-follow={isStickyFollow ? "on" : "off"}
        className={`grid w-full min-w-0 max-w-full gap-3 transition-[padding] duration-150 ${
          isStickyFollow
            ? "max-lg:sticky max-lg:top-[68px] max-lg:z-30"
            : ""
        } ${
          isMobileCompactStuck
            ? "max-lg:gap-2 max-lg:rounded-2xl max-lg:bg-[var(--vk-color-bg)] max-lg:pb-1.5"
            : ""
        }`}
      >
        <div
          className={`flex min-w-0 max-w-full flex-wrap items-center justify-between gap-2 rounded-2xl border-2 border-[var(--vk-color-border)] bg-[var(--vk-color-surface)] px-2 py-2 shadow-[5px_6px_0_var(--sk-soft)] min-[360px]:px-3 sm:gap-2.5 sm:px-4 sm:py-2.5 ${
            isMobileCompactStuck ? "max-lg:gap-1.5 max-lg:py-1.5" : ""
          }`}
        >
          <div className="flex w-full min-w-0 items-center gap-2 sm:w-auto sm:flex-1">
            <span className="cel-badge shrink-0">
              Mode: {config.mode === "single" ? "Single" : "Tiling"}
            </span>
            {config.protectionLevel !== "standard" ? (
              <span className="cel-badge shrink-0">
                {config.protectionLevel === "max" ? "Maksimal" : "Anti-AI"}
              </span>
            ) : null}
            {media?.kind === "video" && config.videoMotionMode !== "static" ? (
              <span className="cel-badge shrink-0">
                {config.videoMotionMode === "floating"
                  ? "Gerak Halus"
                  : "Pindah Zona"}
              </span>
            ) : null}
            {media ? (
              <span
                title={`${media.filename} · ${media.width} x ${media.height} px${media.sizeLabel ? ` · ${media.sizeLabel}` : ""}`}
                className="cel-mono block min-w-0 flex-1 truncate text-xs font-semibold text-[var(--vk-color-muted)]"
              >
                {media.filename} · {media.width} x {media.height} px
                {media.sizeLabel ? ` · ${media.sizeLabel}` : ""}
              </span>
            ) : (
              <span
                title="Menunggu media lokal dari perangkat"
                className="block min-w-0 flex-1 truncate text-xs font-medium text-[var(--vk-color-muted)]"
              >
                Menunggu media lokal dari perangkat
              </span>
            )}
          </div>

          <div className="flex w-full flex-wrap items-center justify-between gap-0.5 min-[360px]:gap-1.5 sm:w-auto sm:justify-end sm:gap-2">
            <div className="flex shrink-0 items-center gap-0.5 sm:gap-1.5">
              <button
                type="button"
                onClick={() => onZoomChange(Math.max(50, zoomPercent - 15))}
                aria-label="Perkecil pratinjau"
                className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-xl border-2 border-[var(--vk-color-border)] bg-[var(--vk-color-surface-alt)] text-[var(--vk-color-text)] transition-colors hover:bg-[var(--vk-color-surface)] active:translate-y-px motion-reduce:active:translate-y-0"
              >
                <ZoomOut className="h-4 w-4" aria-hidden="true" />
              </button>
              <span className="cel-mono min-w-7 text-center text-xs font-bold min-[360px]:min-w-8 sm:min-w-11">
                {zoomPercent}%
              </span>
              <button
                type="button"
                onClick={() => onZoomChange(Math.min(180, zoomPercent + 15))}
                aria-label="Perbesar pratinjau"
                className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-xl border-2 border-[var(--vk-color-border)] bg-[var(--vk-color-surface-alt)] text-[var(--vk-color-text)] transition-colors hover:bg-[var(--vk-color-surface)] active:translate-y-px motion-reduce:active:translate-y-0"
              >
                <ZoomIn className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
            <div className="flex shrink-0 items-center gap-0.5 min-[360px]:gap-1.5 sm:gap-2">
              <button
                type="button"
                onClick={resetPosition}
                aria-label="Reset Posisi"
                className="inline-flex min-h-11 shrink-0 items-center gap-1 rounded-xl border-2 border-[var(--vk-color-border)] bg-[var(--vk-color-surface)] px-1.5 text-xs font-bold text-[var(--vk-color-text)] transition-colors hover:bg-[var(--vk-color-surface-alt)] active:translate-y-px motion-reduce:active:translate-y-0 min-[360px]:px-2 sm:gap-1.5 sm:px-3"
              >
                <RotateCcw className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <span>
                  Reset<span className="hidden sm:inline"> Posisi</span>
                </span>
              </button>
              <button
                type="button"
                onClick={toggleStickyFollow}
                aria-pressed={isStickyFollow}
                aria-label={
                  isStickyFollow
                    ? "Lepas kanvas dari layar saat scroll"
                    : "Sematkan kanvas agar mengikuti layar saat scroll"
                }
                title={
                  isStickyFollow
                    ? "Pratinjau mengikuti layar (klik untuk lepas)"
                    : "Pratinjau statis (klik untuk ikuti layar)"
                }
                className={`inline-flex min-h-11 shrink-0 items-center gap-1 rounded-xl border-2 border-[var(--vk-color-border)] px-1.5 text-xs font-bold transition-colors active:translate-y-px motion-reduce:active:translate-y-0 min-[360px]:px-2 sm:gap-1.5 sm:px-3 ${
                  isStickyFollow
                    ? "bg-[var(--vk-color-accent)] text-[var(--vk-color-primary-contrast)] shadow-[2px_2px_0_var(--vk-color-border)] hover:brightness-95"
                    : "bg-[var(--vk-color-surface)] text-[var(--vk-color-muted)] hover:bg-[var(--vk-color-surface-alt)]"
                }`}
              >
                {isStickyFollow ? (
                  <Pin className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                ) : (
                  <PinOff className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                )}
                <span>
                  {isStickyFollow ? (
                    <>
                      Ikuti<span className="hidden sm:inline"> Layar</span>
                    </>
                  ) : (
                    "Statis"
                  )}
                </span>
              </button>
            </div>
          </div>
        </div>

        <div
          data-lenis-prevent={zoomPercent > 100 ? true : undefined}
          className={`relative flex min-h-[340px] w-full min-w-0 max-w-full rounded-2xl border-[3px] border-[var(--vk-color-border)] p-3 shadow-[7px_8px_0_var(--sk-acc)] sm:min-h-[440px] sm:p-5 lg:min-h-[480px] lg:max-h-[calc(100dvh-164px)] [--stage-preview-h:clamp(300px,56dvh,540px)] lg:[--stage-preview-h:clamp(420px,calc(100dvh-212px),640px)] ${
            zoomPercent > 100 ? "overflow-auto" : "overflow-hidden"
          } ${
            isMobileCompactStuck
              ? "max-lg:min-h-[180px] max-lg:max-h-[30dvh] max-lg:p-2 max-lg:[--stage-preview-h:clamp(155px,25dvh,220px)]"
              : ""
          }`}
          style={{
            backgroundColor: "var(--stage-checker-bg)",
            backgroundImage:
              "linear-gradient(45deg, var(--stage-checker-tile) 25%, transparent 25%), linear-gradient(-45deg, var(--stage-checker-tile) 25%, transparent 25%), linear-gradient(45deg, transparent 75%, var(--stage-checker-tile) 75%), linear-gradient(-45deg, transparent 75%, var(--stage-checker-tile) 75%)",
            backgroundSize: "24px 24px",
            backgroundPosition: "0 0, 0 12px, 12px -12px, -12px 0",
          }}
        >
          {!media ? (
            <div
              data-state="empty"
              className={`m-auto flex w-full max-w-md flex-col items-center gap-3 rounded-2xl border-2 border-[var(--vk-color-border)] bg-[var(--stage-empty-bg)] p-5 text-center text-[var(--vk-color-text)] shadow-[5px_6px_0_var(--sk-soft)] sm:p-6 ${
                isMobileCompactStuck
                  ? "max-lg:max-w-full max-lg:items-stretch max-lg:gap-2.5 max-lg:p-3 max-lg:text-left"
                  : ""
              }`}
            >
              <div
                className={`flex flex-col items-center gap-3 ${
                  isMobileCompactStuck
                    ? "max-lg:flex-row max-lg:items-center max-lg:gap-2.5"
                    : ""
                }`}
              >
                <span
                  className={`inline-flex h-12 w-12 shrink-0 items-center justify-center rounded-xl border-2 border-[var(--stage-icon-border)] bg-[var(--stage-icon-bg)] text-[var(--stage-icon-fg)] ${
                    isMobileCompactStuck ? "max-lg:h-10 max-lg:w-10" : ""
                  }`}
                >
                  <ImagePlus className="h-6 w-6" aria-hidden="true" />
                </span>
                <div className="grid min-w-0 flex-1 gap-1">
                  <h2
                    className={`font-extrabold text-[var(--vk-color-text)] ${
                      isMobileCompactStuck
                        ? "max-lg:text-sm max-lg:leading-snug text-base"
                        : "text-base"
                    }`}
                    style={{ fontFamily: "var(--vk-font-display)" }}
                  >
                    {emptyTitle}
                  </h2>
                  <p
                    className={`text-sm text-[var(--vk-color-muted)] ${
                      isMobileCompactStuck ? "max-lg:hidden" : ""
                    }`}
                  >
                    {emptyDescription}
                  </p>
                </div>
              </div>
              {onPickMediaClick ? (
                <button
                  type="button"
                  onClick={onPickMediaClick}
                  className={`mt-1 inline-flex min-h-11 shrink-0 items-center justify-center rounded-xl border-2 border-[var(--vk-color-border)] bg-[var(--vk-color-primary)] px-4 text-sm font-extrabold text-[var(--vk-color-primary-contrast)] shadow-[3px_3px_0_var(--vk-color-border)] transition-transform hover:-translate-y-0.5 ${
                    isMobileCompactStuck
                      ? "max-lg:mt-0 max-lg:w-full max-lg:px-3 max-lg:text-xs"
                      : ""
                  }`}
                >
                  Pilih Media dari Perangkat
                </button>
              ) : null}
            </div>
          ) : (
            <div
              ref={mediaBoxRef}
              className="relative m-auto shrink-0 select-none overflow-hidden rounded-lg border-2 border-[var(--vk-color-border)] bg-black shadow-[4px_4px_0_var(--sk-soft)]"
              style={{
                width: `calc(min(100%, var(--stage-preview-h) * ${(media.height > 0 ? media.width / media.height : 16 / 9).toFixed(4)}) * ${(zoomPercent / 100).toFixed(3)})`,
                aspectRatio: `${media.width} / ${media.height}`,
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
                {config.protectionLevel === "max" ? (
                  <svg
                    aria-hidden="true"
                    data-anti-ai-grid="true"
                    className="pointer-events-none absolute inset-0 h-full w-full opacity-25"
                  >
                    <defs>
                      <pattern
                        id="anti-ai-micro-grid"
                        width="18"
                        height="18"
                        patternUnits="userSpaceOnUse"
                      >
                        <path
                          d="M 0 18 L 18 0 M -4 4 L 4 -4 M 14 22 L 22 14"
                          stroke="#FF5FA8"
                          strokeWidth="0.9"
                        />
                        <path
                          d="M 0 0 L 18 18 M -4 14 L 4 22 M 14 -4 L 22 4"
                          stroke="#1D1A4A"
                          strokeWidth="0.9"
                          strokeOpacity="0.7"
                        />
                      </pattern>
                    </defs>
                    <rect
                      width="100%"
                      height="100%"
                      fill="url(#anti-ai-micro-grid)"
                    />
                  </svg>
                ) : null}
                {placements.map((p, idx) => {
                  const leftPct = (p.centerX / media.width) * 100;
                  const topPct = (p.centerY / media.height) * 100;
                  const widthPct = (p.width / media.width) * 100;
                  const heightPct = (p.height / media.height) * 100;
                  const rotationDeg = (p.rotationRad * 180) / Math.PI;
                  const isInteractiveSingle = config.mode === "single" && idx === 0;

                  return (
                    <div
                      key={config.mode === "single" ? "single-wm" : `tile-${idx}`}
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
                      onPointerCancel={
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
                        transform: `translate(-50%, -50%) rotate(${rotationDeg.toFixed(2)}deg)`,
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
                        style={{
                          opacity: p.alpha,
                          mixBlendMode:
                            config.protectionLevel !== "standard"
                              ? "hard-light"
                              : undefined,
                        }}
                      />

                      {isInteractiveSingle ? (
                        <>
                          <button
                            type="button"
                            aria-label="Ubah ukuran watermark dari sudut kanan bawah"
                            onPointerDown={(e) => startResize(e, leftPct, topPct)}
                            onPointerMove={handlePointerMove}
                            onPointerUp={handlePointerUp}
                            onPointerCancel={handlePointerUp}
                            onKeyDown={(e) => {
                              if (e.key.startsWith("Arrow")) e.stopPropagation();
                            }}
                            className="absolute right-0 bottom-0 flex h-11 w-11 translate-x-1/2 translate-y-1/2 cursor-nwse-resize touch-none items-center justify-center bg-transparent"
                          >
                            <span className="pointer-events-none h-5 w-5 rounded-sm border-2 border-[#1D1A4A] bg-[#FEF08A]" />
                          </button>
                          <button
                            type="button"
                            aria-label="Ubah ukuran watermark dari sudut kiri atas"
                            onPointerDown={(e) => startResize(e, leftPct, topPct)}
                            onPointerMove={handlePointerMove}
                            onPointerUp={handlePointerUp}
                            onPointerCancel={handlePointerUp}
                            onKeyDown={(e) => {
                              if (e.key.startsWith("Arrow")) e.stopPropagation();
                            }}
                            className="absolute top-0 left-0 flex h-11 w-11 -translate-x-1/2 -translate-y-1/2 cursor-nwse-resize touch-none items-center justify-center bg-transparent"
                          >
                            <span className="pointer-events-none h-5 w-5 rounded-sm border-2 border-[#1D1A4A] bg-[#FEF08A]" />
                          </button>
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
    </>
  );
}
