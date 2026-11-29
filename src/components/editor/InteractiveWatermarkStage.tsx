"use client";

import React, { useMemo, useRef, useState } from "react";
import type { WatermarkConfig } from "@/core/domain";
import {
  computePlacements,
  pointerDeltaToNormalizedPos,
  resizeDeltaToScalePercent,
  type Dimensions,
} from "@/core/watermark";

export interface InteractiveWatermarkStageProps {
  mediaDim: Dimensions;
  watermarkDim: Dimensions;
  watermarkPreviewUrl: string | null;
  config: WatermarkConfig;
  onConfigChange: (next: WatermarkConfig) => void;
  children: React.ReactNode;
}

export function InteractiveWatermarkStage({
  mediaDim,
  watermarkDim,
  watermarkPreviewUrl,
  config,
  onConfigChange,
  children,
}: InteractiveWatermarkStageProps) {
  const stageRef = useRef<HTMLDivElement | null>(null);
  const [dragState, setDragState] = useState<{
    mode: "move" | "resize";
    pointerId: number;
    startX: number;
    startY: number;
    startConfig: WatermarkConfig;
    baseXRatio: number;
    baseYRatio: number;
  } | null>(null);

  const placements = useMemo(
    () => computePlacements(mediaDim, watermarkDim, config),
    [mediaDim, watermarkDim, config]
  );

  const primary = placements[0] ?? null;
  const activeCenterXRatio = primary ? primary.centerX / mediaDim.width : config.xRatio;
  const activeCenterYRatio = primary ? primary.centerY / mediaDim.height : config.yRatio;

  const startDrag = (
    event: React.PointerEvent<HTMLElement>,
    mode: "move" | "resize"
  ) => {
    if (config.mode !== "single") return;
    event.preventDefault();
    event.stopPropagation();
    event.currentTarget.setPointerCapture(event.pointerId);

    setDragState({
      mode,
      pointerId: event.pointerId,
      startX: event.clientX,
      startY: event.clientY,
      startConfig: config,
      baseXRatio: activeCenterXRatio,
      baseYRatio: activeCenterYRatio,
    });
  };

  const handlePointerMove = (event: React.PointerEvent<HTMLElement>) => {
    if (!dragState || event.pointerId !== dragState.pointerId) return;
    const stageEl = stageRef.current;
    if (!stageEl) return;
    const rect = stageEl.getBoundingClientRect();

    const dx = event.clientX - dragState.startX;
    const dy = event.clientY - dragState.startY;

    if (dragState.mode === "move") {
      const nextPos = pointerDeltaToNormalizedPos(
        { left: rect.left, top: rect.top, width: rect.width, height: rect.height },
        { xRatio: dragState.baseXRatio, yRatio: dragState.baseYRatio },
        { x: dx, y: dy }
      );
      onConfigChange({
        ...dragState.startConfig,
        positionPreset: "custom",
        xRatio: Number(nextPos.xRatio.toFixed(4)),
        yRatio: Number(nextPos.yRatio.toFixed(4)),
      });
      return;
    }

    const nextScale = resizeDeltaToScalePercent(
      { left: rect.left, top: rect.top, width: rect.width, height: rect.height },
      dragState.startConfig.scalePercent,
      dx * 2
    );
    onConfigChange({
      ...dragState.startConfig,
      scalePercent: nextScale,
    });
  };

  const endDrag = (event: React.PointerEvent<HTMLElement>) => {
    if (!dragState || event.pointerId !== dragState.pointerId) return;
    setDragState(null);
  };

  const handleBoxKeyDown = (event: React.KeyboardEvent<HTMLDivElement>) => {
    if (config.mode !== "single") return;
    const step = event.shiftKey ? 0.05 : 0.01;
    let dx = 0;
    let dy = 0;
    if (event.key === "ArrowLeft") dx = -step;
    if (event.key === "ArrowRight") dx = step;
    if (event.key === "ArrowUp") dy = -step;
    if (event.key === "ArrowDown") dy = step;
    if (dx !== 0 || dy !== 0) {
      event.preventDefault();
      const clamp01 = (v: number) => Math.min(1, Math.max(0, Number(v.toFixed(4))));
      onConfigChange({
        ...config,
        positionPreset: "custom",
        xRatio: clamp01(activeCenterXRatio + dx),
        yRatio: clamp01(activeCenterYRatio + dy),
      });
    }
  };

  return (
    <div className="cw-canvas-stage">
      <div className="cw-checker p-3">
        <div
          ref={stageRef}
          className="cw-stage-surface"
          style={{ aspectRatio: `${mediaDim.width} / ${mediaDim.height}` }}
          onPointerMove={handlePointerMove}
          onPointerUp={endDrag}
          onPointerCancel={endDrag}
        >
          {children}

          <div className="cw-wm-overlay">
            {placements.map((placement, index) => {
              const leftPct = (placement.x / mediaDim.width) * 100;
              const topPct = (placement.y / mediaDim.height) * 100;
              const widthPct = (placement.width / mediaDim.width) * 100;
              const heightPct = (placement.height / mediaDim.height) * 100;
              const isInteractiveSingle = config.mode === "single" && index === 0;

              return (
                <div
                  key={index}
                  className={
                    watermarkPreviewUrl
                      ? "cw-wm-box"
                      : "cw-wm-box cw-wm-box--sample"
                  }
                  style={{
                    left: `${leftPct}%`,
                    top: `${topPct}%`,
                    width: `${widthPct}%`,
                    height: `${heightPct}%`,
                    opacity: placement.opacity,
                    transform: `rotate(${placement.rotationDeg}deg)`,
                    pointerEvents: isInteractiveSingle ? "auto" : "none",
                  }}
                  onPointerDown={
                    isInteractiveSingle ? (e) => startDrag(e, "move") : undefined
                  }
                  onKeyDown={isInteractiveSingle ? handleBoxKeyDown : undefined}
                  tabIndex={isInteractiveSingle ? 0 : undefined}
                  role={isInteractiveSingle ? "application" : undefined}
                  aria-label={
                    isInteractiveSingle
                      ? "Area geser Watermark Custom, gunakan panah keyboard atau seret"
                      : undefined
                  }
                >
                  {watermarkPreviewUrl ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={watermarkPreviewUrl}
                      alt="Pratinjau Watermark Custom"
                      draggable={false}
                      style={{
                        width: "100%",
                        height: "100%",
                        objectFit: "contain",
                        display: "block",
                        pointerEvents: "none",
                      }}
                    />
                  ) : (
                    <span>WATERMARK ANDA</span>
                  )}

                  {isInteractiveSingle ? (
                    <>
                      <span className="cw-wm-handle cw-wm-handle--tl" aria-hidden="true" />
                      <span className="cw-wm-handle cw-wm-handle--tr" aria-hidden="true" />
                      <span className="cw-wm-handle cw-wm-handle--bl" aria-hidden="true" />
                      <button
                        type="button"
                        className="cw-wm-resize-btn"
                        aria-label="Ubah ukuran watermark"
                        onPointerDown={(e) => startDrag(e, "resize")}
                      />
                    </>
                  ) : null}
                </div>
              );
            })}
          </div>
        </div>
      </div>

      <div className="cw-canvas-meta cw-tabular">
        <span>Geser atau tarik handle sudut untuk ubah posisi &amp; ukuran</span>
        <span>
          Koordinat X: {Math.round(activeCenterXRatio * 100)}% · Y:{" "}
          {Math.round(activeCenterYRatio * 100)}%
        </span>
        <span>Rasio Watermark: Terkunci</span>
      </div>
    </div>
  );
}

